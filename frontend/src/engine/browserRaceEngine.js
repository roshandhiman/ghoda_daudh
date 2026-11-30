/**
 * Browser Web Worker Multithreaded Race Engine (Vercel / static-hosting mode).
 * Spawns one real Web Worker thread per participant horse when no Java backend is reachable.
 */

const WORKER_SCRIPT = `
  const PACE_MULTIPLIER = 0.60;
  let horseId = '';
  let playerName = '';
  let threadName = '';
  let position = 0;
  let leaderPosition = 0;
  let stopped = false;

  function rand(min, max) {
    return min + Math.random() * (max - min);
  }

  function stepLoop() {
    if (stopped || position >= 100) return;

    const delay = Math.floor(rand(75, 116));
    setTimeout(() => {
      if (stopped || position >= 100) return;

      let step = rand(0.75, 1.50);
      const gap = leaderPosition - position;

      if (gap > 3.5) {
        step += Math.min(0.65, gap * 0.06);
      } else if (gap <= 0.4 && position > 15 && Math.random() < 0.32) {
        step *= 0.78;
      }

      const burstChance = position >= 75 ? 0.22 : 0.14;
      const roll = Math.random();
      if (roll < burstChance) {
        step += rand(0.45, 0.95);
      } else if (roll > 0.92) {
        step *= 0.55;
      }

      position = Math.min(100, position + step * PACE_MULTIPLIER);
      self.postMessage({ type: 'TICK', horseId, playerName, threadName, position });

      if (position >= 100) {
        self.postMessage({ type: 'DONE', horseId, playerName, threadName });
      } else {
        stepLoop();
      }
    }, delay);
  }

  self.onmessage = (e) => {
    const msg = e.data;
    if (msg.cmd === 'INIT') {
      horseId = msg.horseId;
      playerName = msg.playerName;
      threadName = msg.threadName;
      self.postMessage({ type: 'READY', horseId });
    } else if (msg.cmd === 'GO') {
      stepLoop();
    } else if (msg.cmd === 'LEADER') {
      leaderPosition = msg.leaderPosition;
    } else if (msg.cmd === 'STOP') {
      stopped = true;
    }
  };
`;

class BrowserRaceEngine {
  constructor() {
    this.horses = []
    this.workers = new Map()
    this.blobUrl = null
    this.raceId = null
    this.prize = 0
    this.entranceFee = 300
    this.startTime = 0
    this.finishOrder = []
    this.winnerDeclared = false
    this.listener = null
  }

  setup(playerNames, entranceFee = 300) {
    this.reset()
    this.raceId = `browser-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`
    this.entranceFee = entranceFee
    this.prize = entranceFee * playerNames.length
    this.finishOrder = []
    this.winnerDeclared = false

    this.horses = playerNames.map((name, i) => ({
      id: `horse-${i + 1}`,
      lane: i + 1,
      playerName: name,
      position: 0,
      finished: false,
      place: 0,
      threadName: `WorkerThread-${i + 1}-${name.replace(/\s+/g, '')}`,
    }))

    return {
      raceId: this.raceId,
      status: 'READY',
      horses: this.horses.map(h => ({ ...h })),
      entranceFee: this.entranceFee,
      prizePool: this.prize,
      prize: this.prize,
      message: `Browser mode ready! ${this.horses.length} Web Worker threads prepared. Winner gets ₹${this.prize}!`,
    }
  }

  start(onEvent, onError) {
    this.listener = onEvent
    this.stopWorkers()
    this.finishOrder = []
    this.winnerDeclared = false
    for (const horse of this.horses) Object.assign(horse, { position: 0, finished: false, place: 0 })

    const blob = new Blob([WORKER_SCRIPT], { type: 'application/javascript' })
    this.blobUrl = URL.createObjectURL(blob)

    let readyCount = 0
    const total = this.horses.length
    const shuffled = [...this.horses].sort(() => Math.random() - 0.5)

    const releaseAll = () => {
      this.startTime = performance.now()
      this.emit({
        type: 'RACE_STARTED',
        raceId: this.raceId,
        horses: this.horses.map(h => ({ ...h })),
        entranceFee: this.entranceFee,
        prizePool: this.prize,
        prize: this.prize,
      })
      for (const worker of this.workers.values()) {
        worker.postMessage({ cmd: 'GO' })
      }
    }

    for (const h of shuffled) {
      let worker
      try {
        worker = new Worker(this.blobUrl)
      } catch (error) {
        this.stopWorkers()
        throw error
      }
      this.workers.set(h.id, worker)

      worker.onerror = () => {
        this.stopWorkers()
        onError?.(new Error('A browser race worker could not start. Try starting again.'))
      }
      worker.onmessage = (e) => {
        const msg = e.data
        if (msg.type === 'READY') {
          readyCount++
          if (readyCount === total) {
            releaseAll()
          }
        } else if (msg.type === 'TICK') {
          const target = this.horses.find(x => x.id === msg.horseId)
          if (target) target.position = Math.round(msg.position * 100) / 100

          const leaderPos = Math.max(...this.horses.map(x => x.position))
          for (const w of this.workers.values()) {
            w.postMessage({ cmd: 'LEADER', leaderPosition: leaderPos })
          }

          this.emit({
            type: 'POSITION_UPDATE',
            raceId: this.raceId,
            horseId: msg.horseId,
            playerName: msg.playerName,
            position: Math.round(msg.position * 100) / 100,
            threadName: msg.threadName,
          })
        } else if (msg.type === 'DONE') {
          this.handleFinish(msg.horseId)
        }
      }

      worker.postMessage({
        cmd: 'INIT',
        horseId: h.id,
        playerName: h.playerName,
        threadName: h.threadName,
      })
    }

    return {
      raceId: this.raceId,
      status: 'RACING',
      message: `Web Worker threads launched! ${total} horses racing concurrently!`,
    }
  }

  handleFinish(horseId) {
    const horse = this.horses.find(h => h.id === horseId)
    if (!horse || horse.finished) return

    horse.finished = true
    horse.position = 100
    const place = this.finishOrder.length + 1
    horse.place = place
    const elapsedMs = Math.max(1, Math.round(performance.now() - this.startTime))
    const isWinner = !this.winnerDeclared
    if (isWinner) this.winnerDeclared = true

    const entry = {
      horseId: horse.id,
      lane: horse.lane,
      playerName: horse.playerName,
      place,
      threadName: horse.threadName,
      elapsedMs,
      prize: isWinner ? this.prize : 0,
    }
    this.finishOrder.push(entry)

    this.emit({
      type: 'HORSE_FINISHED',
      raceId: this.raceId,
      ...entry,
      isWinner,
    })

    if (this.finishOrder.length === this.horses.length) {
      this.stopWorkers()
      this.emit({
        type: 'RACE_OVER',
        raceId: this.raceId,
        winner: this.finishOrder[0]?.playerName || '',
        prize: this.prize,
        finishOrder: [...this.finishOrder],
        horses: this.horses.map(h => ({ ...h })),
      })
    }
  }

  emit(payload) {
    if (this.listener) this.listener(payload)
  }

  stopWorkers() {
    for (const w of this.workers.values()) {
      w.postMessage({ cmd: 'STOP' })
      w.terminate()
    }
    this.workers.clear()
    if (this.blobUrl) {
      URL.revokeObjectURL(this.blobUrl)
      this.blobUrl = null
    }
  }

  reset() {
    this.stopWorkers()
    this.horses = []
    this.finishOrder = []
    this.winnerDeclared = false
    this.raceId = null
    this.listener = null
  }
}

export const browserRaceEngine = new BrowserRaceEngine()
