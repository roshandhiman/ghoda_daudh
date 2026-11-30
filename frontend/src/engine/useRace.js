import { useEffect, useRef, useState } from 'react'
import { browserRaceEngine } from './browserRaceEngine'
import { raceAudio } from '../sound/raceAudio'

const javaOrigin = (import.meta.env.VITE_API_BASE || '').replace(/\/$/, '')
const api = action => `${javaOrigin}/api/race/${action}`
const sleep = duration => new Promise(resolve => setTimeout(resolve, duration))

const initialState = {
  phase: 'setup', race: null, horses: [], results: [], elapsed: 0, countdown: '',
  busy: false, error: '',
}

async function request(action, options) {
  const response = await fetch(api(action), {
    signal: AbortSignal.timeout(4500),
    ...options,
  })
  if (!response.headers.get('content-type')?.includes('application/json')) {
    throw new Error('The Java server did not return race data.')
  }
  const data = await response.json()
  if (!response.ok) throw new Error(data.error || 'The Java server could not continue the race.')
  return data
}

export function useRace() {
  const [state, setState] = useState(initialState)
  const session = useRef(null)
  const setupPending = useRef(false)

  function patch(updates) {
    setState(prev => ({ ...prev, ...(typeof updates === 'function' ? updates(prev) : updates) }))
  }

  function closeSync(race) {
    race.stream?.close()
    clearTimeout(race.poll)
    clearInterval(race.clock)
  }

  useEffect(() => () => {
    if (session.current) closeSync(session.current)
    session.current = null
    browserRaceEngine.reset()
    raceAudio.setRacing(false)
  }, [])

  async function prepare(names, entranceFee) {
    if (setupPending.current || session.current) return
    setupPending.current = true
    patch({ busy: true, error: '' })
    try {
      let useJava = Boolean(javaOrigin)
      if (!useJava && import.meta.env.DEV) {
        useJava = await request('status').then(() => true, () => false)
      }
      const data = useJava
        ? await request('setup', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ playerNames: names, entranceFee }),
        })
        : browserRaceEngine.setup(names, entranceFee)
      session.current = { id: data.raceId, mode: useJava ? 'Java' : 'Browser' }
      patch({
        phase: 'ready', race: { mode: session.current.mode, prize: data.prize },
        horses: data.horses.map(horse => ({ ...horse, position: 0, finished: false })),
        busy: false,
      })
    } catch (error) {
      patch({ error: error.message, busy: false })
    } finally {
      setupPending.current = false
    }
  }

  function markStarted(race) {
    if (race.startTime || race.done) return
    race.startTime = performance.now()
    patch({ phase: 'racing', countdown: '', busy: false })
    raceAudio.setRacing(true)
    race.clock = setInterval(() => patch({ elapsed: performance.now() - race.startTime }), 100)
  }

  function markFinished(race, data) {
    if (race.done) return
    race.done = true
    const results = data.finishOrder || []
    closeSync(race)
    raceAudio.setRacing(false)
    raceAudio.finish()
    patch(prev => ({
      phase: 'done',
      horses: data.horses ?? prev.horses,
      elapsed: results.at(-1)?.elapsedMs ?? prev.elapsed,
      results,
    }))
  }

  function receive(race, message) {
    if (session.current !== race || race.done || (message.raceId && message.raceId !== race.id)) return
    if (message.type === 'RACE_STARTED') markStarted(race)
    if (message.type === 'RACE_OVER') markFinished(race, message)
    if (message.type === 'CONNECTED' && message.horses) mergeHorses(message.horses)
    if (message.type === 'POSITION_UPDATE' || message.type === 'HORSE_FINISHED') {
      const finished = message.type === 'HORSE_FINISHED'
      patch(prev => ({
        horses: prev.horses.map(horse => horse.id !== message.horseId ? horse : {
          ...horse,
          position: finished ? 100 : Math.max(horse.position, message.position),
          finished: finished || horse.finished,
          place: message.place ?? horse.place,
        }),
      }))
    }
  }

  function mergeHorses(horses) {
    const byId = new Map(horses.map(horse => [horse.id, horse]))
    patch(prev => ({
      horses: prev.horses.map(horse => {
        const update = byId.get(horse.id)
        if (!update) return horse
        return {
          ...horse, ...update, position: Math.max(horse.position, update.position),
          finished: horse.finished || update.finished, place: horse.place || update.place,
        }
      }),
    }))
  }

  function syncJava(race) {
    const stream = new EventSource(api('stream'))
    race.stream = stream
    stream.onmessage = event => {
      try {
        receive(race, JSON.parse(event.data))
      } catch (error) {
        console.warn('Ignored an unreadable race event:', error)
      }
    }
    const poll = async () => {
      try {
        const snapshot = await request('status')
        if (session.current !== race || race.done || !race.starting) return
        if (snapshot.raceId === race.id) {
          if (snapshot.status === 'FINISHED') return markFinished(race, snapshot)
          if (snapshot.status === 'RACING') markStarted(race)
          if (snapshot.horses) mergeHorses(snapshot.horses)
        } else {
          closeSync(race)
          race.done = true
          raceAudio.setRacing(false)
          patch({ phase: 'setup', race: null, horses: [], busy: false,
            error: 'The Java race was replaced. Set up a new race to continue.' })
          session.current = null
          return
        }
      } catch {
        // SSE can still deliver live positions during a temporary polling failure.
      }
      if (session.current === race && !race.done && race.starting) race.poll = setTimeout(poll, 500)
    }
    race.poll = setTimeout(poll, 650)
  }

  async function start() {
    const race = session.current
    if (!race || race.starting) return
    race.starting = true
    patch({ phase: 'countdown', busy: true, error: '' })
    for (const count of ['3', '2', '1', 'GO!']) {
      if (session.current !== race) return
      patch({ countdown: count })
      raceAudio.countdown(count === 'GO!')
      await sleep(count === 'GO!' ? 300 : 690)
    }
    if (session.current !== race) return
    try {
      if (race.mode === 'Browser') {
        browserRaceEngine.start(event => receive(race, event), error => failStart(race, error))
      } else {
        syncJava(race)
        await request('start', { method: 'POST' })
        if (session.current === race) markStarted(race)
      }
    } catch (error) {
      if (!race.startTime) failStart(race, error)
    }
  }

  function failStart(race, error) {
    if (session.current !== race || race.done) return
    closeSync(race)
    race.starting = false
    race.startTime = undefined
    raceAudio.setRacing(false)
    patch(prev => ({
      phase: 'ready', countdown: '', busy: false, error: error.message, elapsed: 0,
      horses: prev.horses.map(horse => ({ ...horse, position: 0, finished: false, place: 0 })),
    }))
  }

  async function reset() {
    const race = session.current
    if (!race || race.resetting) return
    race.resetting = true
    closeSync(race)
    browserRaceEngine.reset()
    raceAudio.setRacing(false)
    patch({ busy: true })
    if (race.mode === 'Java') {
      try {
        await request('reset', { method: 'POST' })
      } catch (error) {
        if (session.current === race) {
          session.current = null
          setState({ ...initialState, error: error.message })
        }
        return
      }
    }
    if (session.current !== race) return
    session.current = null
    setState(initialState)
  }

  return { ...state, prepare, start, reset }
}
