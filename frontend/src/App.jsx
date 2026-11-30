import { useState, useEffect, useRef } from 'react'
import { PixelHorseSprite, PixelBush, PixelCloud, PixelTrophy } from './components/PixelSprites'
import { arcadeAudio } from './sound/arcadeAudio'
import { browserRaceEngine } from './engine/browserRaceEngine'

const API_BASE = (import.meta.env.VITE_API_BASE || '').replace(/\/$/, '')

const DEFAULT_ENTRANCE_FEE = 300
const DEMO_NAMES = ['BLITZ', 'THUNDER', 'PIXEL', 'ROCKET', 'COMET', 'NITRO', 'FLASH', 'TURBO']
const TRACK_WORLD_WIDTH = 3000
const START_LINE_X = 90
const FINISH_LINE_X = 2820
const TOTAL_METERS = 1000
const BUSH_COUNT = 18
const MARKERS = [100, 200, 300, 400, 500, 600, 700, 800, 900]

const HORSE_STYLES = [
  { coat: '#C66B27', mane: '#4A2511', jockey: '#FF3355' },
  { coat: '#3B3B48', mane: '#111116', jockey: '#38BDF8' },
  { coat: '#EAB308', mane: '#854D0E', jockey: '#22C55E' },
  { coat: '#F5F5F4', mane: '#9CA3AF', jockey: '#A855F7' },
  { coat: '#9A3412', mane: '#29150A', jockey: '#F97316' },
  { coat: '#64748B', mane: '#1E293B', jockey: '#EC4899' },
  { coat: '#D97706', mane: '#451A03', jockey: '#14B8A6' },
  { coat: '#78350F', mane: '#1C0D04', jockey: '#E11D48' },
]

const CONFETTI_COLORS = ['#FFD700', '#FF3355', '#38BDF8', '#4ADE80', '#F472B6', '#FACC15']

function RaceTrack({ horses, winnerId, gallopFrame, isRacing, prize, elapsedMs }) {
  const viewportRef = useRef(null)
  const [viewportWidth, setViewportWidth] = useState(960)

  useEffect(() => {
    const el = viewportRef.current
    if (!el) return
    const updateWidth = () => {
      if (el.clientWidth > 0) setViewportWidth(el.clientWidth)
    }
    updateWidth()
    const observer = new ResizeObserver(updateWidth)
    observer.observe(el)
    return () => observer.disconnect()
  }, [])

  // Compute leader progress, remaining distance, and side-scrolling camera offset
  const sortedByPos = [...horses].sort((a, b) => (b.position || 0) - (a.position || 0))
  const leader = sortedByPos[0]
  const leaderPct = Math.min(Math.max(leader?.position || 0, 0), 100)
  const coveredMeters = Math.round((leaderPct / 100) * TOTAL_METERS)
  const remainingMeters = Math.max(0, TOTAL_METERS - coveredMeters)

  const runnableSpan = FINISH_LINE_X - START_LINE_X - 56
  const leaderX = START_LINE_X + (leaderPct / 100) * runnableSpan
  const maxCameraX = Math.max(0, TRACK_WORLD_WIDTH - viewportWidth)
  const cameraX = Math.max(0, Math.min(maxCameraX, leaderX - viewportWidth * 0.6))

  return (
    <div className="racetrack-wrapper">
      {/* TOP HUD BAR: Total distance, Remaining distance, Leader, Timer & Full-Course Minimap */}
      <div className="race-hud-bar">
        <div className="hud-stats-row">
          <div className="hud-pill">
            <span>TOTAL TRACK</span>
            <strong>{TOTAL_METERS}m</strong>
          </div>
          <div className="hud-pill">
            <span>COVERED</span>
            <strong>{coveredMeters}m ({Math.round(leaderPct)}%)</strong>
          </div>
          <div className="hud-pill hud-pill-highlight">
            <span>LEFT TO FINISH</span>
            <strong>{remainingMeters}m</strong>
          </div>
          <div className="hud-pill">
            <span>LEADING</span>
            <strong>{leader ? leader.playerName : '-'}</strong>
          </div>
          <div className="hud-pill">
            <span>TIME / PRIZE</span>
            <strong>{(elapsedMs / 1000).toFixed(1)}s · ₹{prize || 0}</strong>
          </div>
        </div>

        <div className="minimap-wrap">
          <span className="minimap-end-label">0m</span>
          <div className="minimap-track">
            <div className="minimap-fill" style={{ width: `${leaderPct}%` }} />
            {horses.map((h, i) => {
              const p = Math.min(Math.max(h.position || 0, 0), 100)
              const color = HORSE_STYLES[i % HORSE_STYLES.length].jockey
              return (
                <div
                  key={h.id}
                  className="minimap-dot"
                  style={{ left: `${p}%`, background: color }}
                  title={`${h.playerName}: ${Math.round(p)}%`}
                >
                  {leader && leader.id === h.id && (
                    <span className="minimap-dot-label">{h.playerName}</span>
                  )}
                </div>
              )
            })}
          </div>
          <span className="minimap-end-label">{TOTAL_METERS}m</span>
        </div>
      </div>

      {/* SIDE-SCROLLING 3000px TRACK VIEWPORT */}
      <div className="racetrack-scene">
        {/* Cartoon Pixel Sky (subtle parallax with cameraX) */}
        <div className="sky-layer">
          <div className="pixel-sun" />
          <div
            className="cloud-drift-1"
            style={{ left: `${Math.max(5, 18 - (cameraX / TRACK_WORLD_WIDTH) * 14)}%` }}
          >
            <PixelCloud />
          </div>
          <div
            className="cloud-drift-2"
            style={{ left: `${Math.max(25, 62 - (cameraX / TRACK_WORLD_WIDTH) * 20)}%` }}
          >
            <PixelCloud />
          </div>
        </div>

        <div className="track-viewport" ref={viewportRef}>
          <div
            className="track-world"
            style={{ transform: `translateX(-${cameraX}px)` }}
          >
            {/* Top Grass + Pixel Bushes + Fence */}
            <div className="grass-band">
              {Array.from({ length: BUSH_COUNT }, (_, i) => (
                <div key={i} className="bush-slot">
                  <PixelBush variant={i} />
                </div>
              ))}
              <div className="wooden-fence" />
            </div>

            {/* Center Dirt Track with Distance Markers & Lanes */}
            <div className="track-area">
              <div className="start-line" />
              <div className="finish-line" />

              {MARKERS.map(m => {
                const markerX = START_LINE_X + (m / TOTAL_METERS) * runnableSpan
                return (
                  <div key={m} className="distance-marker" style={{ left: `${markerX}px` }}>
                    <span className="distance-marker-badge">{m}m</span>
                  </div>
                )
              })}

              {horses.map((h, i) => {
                const pct = Math.min(Math.max(h.position || 0, 0), 100)
                const style = HORSE_STYLES[i % HORSE_STYLES.length]
                const horseX = START_LINE_X + (pct / 100) * runnableSpan
                const running = isRacing && !h.finished
                const frame = running ? (gallopFrame + i) % 2 : 0

                return (
                  <div key={h.id} className="lane">
                    <div className="lane-number-pill">L{i + 1}</div>
                    <div className="horse-container" style={{ left: `${horseX}px` }}>
                      {running && <div className="dust-puff" />}
                      <PixelHorseSprite
                        coat={style.coat}
                        mane={style.mane}
                        jockey={style.jockey}
                        frame={frame}
                        isWinner={winnerId === h.id}
                      />
                      <div className="horse-tag">
                        <span className="horse-name-label" style={{ borderColor: style.jockey }}>
                          {h.playerName}
                        </span>
                      </div>
                    </div>
                  </div>
                )
              })}
            </div>

            {/* Bottom Grass + Pixel Bushes */}
            <div className="grass-band" style={{ borderTop: '4px solid #166534' }}>
              {Array.from({ length: BUSH_COUNT }, (_, i) => (
                <div key={i} className="bush-slot">
                  <PixelBush variant={i + 1} />
                </div>
              ))}
            </div>
          </div>
        </div>
      </div>

      {/* Live Standings & Remaining Meters per Horse */}
      <div className="leaderboard">
        {sortedByPos.map((h, rank) => {
          const pct = Math.min(Math.max(h.position || 0, 0), 100)
          const leftM = Math.max(0, TOTAL_METERS - Math.round((pct / 100) * TOTAL_METERS))
          return (
            <div key={h.id} className="horse-stat">
              <div className="h-name">
                <span>#{rank + 1} {h.playerName}</span>
                <span>{leftM}m left</span>
              </div>
              <div className="h-thread">{h.threadName || `Thread-${h.lane}`}</div>
              <div className="h-bar-bg">
                <div className="h-bar" style={{ width: `${pct}%` }} />
              </div>
            </div>
          )
        })}
      </div>
    </div>
  )
}

function Confetti() {
  const pieces = Array.from({ length: 36 }, (_, i) => ({
    id: i,
    left: `${(i * 2.8) % 100}%`,
    color: CONFETTI_COLORS[i % CONFETTI_COLORS.length],
    delay: `${(i % 7) * 0.25}s`,
    duration: `${1.8 + (i % 5) * 0.35}s`,
    size: i % 3 === 0 ? '12px' : '9px',
    shape: i % 2 === 0 ? '50%' : '0%',
  }))

  return (
    <div className="confetti-wrap">
      {pieces.map(p => (
        <div
          key={p.id}
          className="confetti-piece"
          style={{
            left: p.left,
            top: '-20px',
            width: p.size,
            height: p.size,
            background: p.color,
            borderRadius: p.shape,
            animationDuration: p.duration,
            animationDelay: p.delay,
          }}
        />
      ))}
    </div>
  )
}

function WinnerScreen({ winner, prize, standings, onPlayAgain }) {
  return (
    <>
      <Confetti />
      <div className="winner-overlay">
        <div className="winner-box">
          <PixelTrophy />
          <div className="winner-name">{winner} WINS THE DERBY!</div>
          <div className="winner-prize">PRIZE MONEY: ₹{prize}</div>

          {standings.length > 0 && (
            <table className="standings-table">
              <thead>
                <tr>
                  <th>RANK</th>
                  <th>PLAYER</th>
                  <th>JAVA THREAD</th>
                  <th>TIME</th>
                </tr>
              </thead>
              <tbody>
                {standings.map(s => (
                  <tr key={s.horseId}>
                    <td style={{ color: s.place === 1 ? '#FFD700' : '#FFF' }}>#{s.place}</td>
                    <td style={{ color: s.place === 1 ? '#4ADE80' : '#FFF' }}>{s.playerName}</td>
                    <td style={{ color: '#7DD3FC' }}>{s.threadName}</td>
                    <td>{(s.elapsedMs / 1000).toFixed(2)}s</td>
                  </tr>
                ))}
              </tbody>
            </table>
          )}

          <button className="pixel-btn btn-gold" onClick={onPlayAgain}>
            PLAY AGAIN
          </button>
        </div>
      </div>
    </>
  )
}

export default function App() {
  const [phase, setPhase] = useState('setup') // 'setup' | 'ready' | 'countdown' | 'racing' | 'done'
  const [numPlayers, setNumPlayers] = useState('4')
  const [entranceFee, setEntranceFee] = useState(DEFAULT_ENTRANCE_FEE)
  const [nameInputs, setNameInputs] = useState([])
  const [gameInfo, setGameInfo] = useState(null)
  const [horses, setHorses] = useState([])
  const [standings, setStandings] = useState([])
  const [winner, setWinner] = useState(null)
  const [winnerId, setWinnerId] = useState(null)
  const [countdownText, setCountdownText] = useState('')
  const [gallopFrame, setGallopFrame] = useState(0)
  const [log, setLog] = useState([])
  const [error, setError] = useState('')
  const [bgmOn, setBgmOn] = useState(false)
  const [elapsedMs, setElapsedMs] = useState(0)
  const [engineMode, setEngineMode] = useState('java') // 'java' | 'browser'

  const sseRef = useRef(null)
  const pollRef = useRef(null)
  const raceIdRef = useRef(null)
  const winnerRef = useRef(null)
  const engineModeRef = useRef('java')

  // Animate 2-frame pixel horse legs and race clock while racing
  useEffect(() => {
    if (phase !== 'racing') return
    const startTs = Date.now()
    setElapsedMs(0)
    const legTimer = setInterval(() => setGallopFrame(f => (f + 1) % 2), 110)
    const clockTimer = setInterval(() => setElapsedMs(Date.now() - startTs), 100)
    return () => {
      clearInterval(legTimer)
      clearInterval(clockTimer)
    }
  }, [phase])

  // Cleanup SSE, polling, and Web Workers on unmount
  useEffect(() => {
    return () => {
      sseRef.current?.close()
      if (pollRef.current) clearInterval(pollRef.current)
      browserRaceEngine.reset()
      arcadeAudio.stopBGM()
    }
  }, [])

  const handleToggleBGM = () => {
    const playing = arcadeAudio.toggleBGM()
    setBgmOn(playing)
  }

  const ensureBgmStarted = () => {
    if (!arcadeAudio.bgmPlaying) {
      arcadeAudio.startBGM()
      setBgmOn(true)
    }
  }

  const handleNumSubmit = () => {
    arcadeAudio.playBlip()
    const n = parseInt(numPlayers, 10)
    if (isNaN(n) || n < 2 || n > 8) {
      setError('Enter between 2 and 8 participants!')
      return
    }
    setError('')
    setNameInputs(Array.from({ length: n }, () => ''))
  }

  const handleFillDemoNames = () => {
    arcadeAudio.playBlip()
    setNameInputs(prev => prev.map((_, i) => DEMO_NAMES[i % DEMO_NAMES.length]))
  }

  const handleSetupGame = async () => {
    arcadeAudio.playBlip()
    const names = nameInputs.map(n => n.trim()).filter(Boolean)
    if (names.length !== nameInputs.length) {
      setError('Please enter a name for every participant!')
      return
    }
    setError('')

    try {
      const res = await fetch('/api/race/setup', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ playerNames: names, entranceFee }),
      })
      const data = await res.json()
      if (!res.ok) {
        setError(data.error || 'Setup failed')
        return
      }
      setGameInfo(data)
      raceIdRef.current = data.raceId || null
      winnerRef.current = null
      setHorses(data.horses.map(h => ({ ...h, position: 0, finished: false })))
      setStandings([])
      setWinner(null)
      setWinnerId(null)
      setElapsedMs(0)
      setLog([`READY: ${names.length} threads created. Winner takes ₹${data.prize}!`])
      setPhase('ready')
    } catch {
      setError('Cannot reach Java backend on :8080. Run ./start.sh first!')
    }
  }

  const applyServerEvent = (data) => {
    if (data.raceId && raceIdRef.current && data.raceId !== raceIdRef.current) {
      return
    }
    switch (data.type) {
      case 'RACE_STARTED':
        setPhase('racing')
        setLog(p => [...p.slice(-8), 'RACE STARTED! All Java horse threads running!'])
        break

      case 'POSITION_UPDATE':
        setHorses(prev =>
          prev.map(h => (h.id === data.horseId ? { ...h, position: data.position, threadName: data.threadName } : h))
        )
        break

      case 'HORSE_FINISHED':
        setHorses(prev =>
          prev.map(h =>
            h.id === data.horseId ? { ...h, position: 100, finished: true, place: data.place } : h
          )
        )
        setStandings(prev => {
          if (prev.some(s => s.horseId === data.horseId)) return prev
          return [...prev, data].sort((a, b) => a.place - b.place)
        })
        setLog(p => [...p.slice(-8), `#${data.place} ${data.playerName} (${data.threadName}) finished!`])
        if (data.isWinner && !winnerRef.current) {
          const w = { name: data.playerName, prize: data.prize }
          winnerRef.current = w
          setWinnerId(data.horseId)
          setWinner(w)
          arcadeAudio.playWinFanfare()
        }
        break

      case 'RACE_OVER':
        setPhase('done')
        if (data.finishOrder) {
          setStandings(data.finishOrder)
        }
        sseRef.current?.close()
        if (pollRef.current) clearInterval(pollRef.current)
        break
    }
  }

  const startLiveSync = () => {
    sseRef.current?.close()
    const sse = new EventSource('/api/race/stream')
    sse.onmessage = (ev) => {
      try {
        const parsed = JSON.parse(ev.data)
        applyServerEvent(parsed)
      } catch {
        // ignore malformed event
      }
    }
    sseRef.current = sse

    // Lightweight fallback poll so UI never misses final standings
    if (pollRef.current) clearInterval(pollRef.current)
    pollRef.current = setInterval(async () => {
      try {
        const res = await fetch('/api/race/status')
        const st = await res.json()
        if (st.raceId && raceIdRef.current && st.raceId !== raceIdRef.current) {
          return
        }
        if (st.horses) {
          setHorses(prev =>
            prev.map(h => {
              const latest = st.horses.find(x => x.id === h.id)
              return latest ? { ...h, ...latest } : h
            })
          )
        }
        if (st.finishOrder && st.finishOrder.length > 0) {
          setStandings(st.finishOrder)
        }
        if (st.status === 'FINISHED') {
          setPhase('done')
          if (st.winner && !winnerRef.current) {
            const w = { name: st.winner, prize: st.prize }
            winnerRef.current = w
            setWinner(w)
            arcadeAudio.playWinFanfare()
          }
          sseRef.current?.close()
          clearInterval(pollRef.current)
        }
      } catch {
        // ignore transient poll error
      }
    }, 220)
  }

  const handleStartRace = async () => {
    ensureBgmStarted()
    setError('')

    // Fast arcade countdown BEFORE opening live race stream/threads: 3 -> 2 -> 1 -> GO!
    setPhase('countdown')
    for (const step of ['3', '2', '1']) {
      setCountdownText(step)
      arcadeAudio.playCountdown(false)
      await new Promise(r => setTimeout(r, 520))
    }
    setCountdownText('GO!')
    arcadeAudio.playCountdown(true)
    await new Promise(r => setTimeout(r, 260))
    setCountdownText('')

    startLiveSync()

    try {
      const res = await fetch('/api/race/start', { method: 'POST' })
      const data = await res.json()
      if (!res.ok) {
        setError(data.error || 'Failed to start race')
        setPhase('ready')
        return
      }
      setPhase('racing')
      setLog(p => [...p.slice(-8), data.message])
    } catch {
      setError('Cannot reach Java backend!')
      setPhase('ready')
    }
  }

  const handleReset = async () => {
    arcadeAudio.playBlip()
    sseRef.current?.close()
    if (pollRef.current) clearInterval(pollRef.current)
    raceIdRef.current = null
    winnerRef.current = null
    try {
      await fetch('/api/race/reset', { method: 'POST' })
    } catch {
      // ignore if backend down
    }
    setPhase('setup')
    setNameInputs([])
    setHorses([])
    setStandings([])
    setWinner(null)
    setWinnerId(null)
    setGameInfo(null)
    setElapsedMs(0)
    setLog([])
    setError('')
  }

  const previewCount = parseInt(numPlayers, 10) || 0
  const previewPool = previewCount * entranceFee

  return (
    <div className="game-screen">
      <button className="bgm-btn" onClick={handleToggleBGM}>
        {bgmOn ? 'BGM: ON' : 'BGM: OFF'}
      </button>

      <div className="game-header">
        <div className="game-title">BLA BLA PIXEL DERBY</div>
        <div className="game-subtitle">MULTITHREADED JAVA HORSE RACE - FIRST THREAD TO FINISH WINS!</div>
      </div>

      <div className={`phase-badge phase-${phase === 'countdown' ? 'racing' : phase}`}>
        {phase === 'setup' && 'INSERT COIN & ENTER PLAYERS'}
        {phase === 'ready' && 'TRACK READY - HIT START RACE!'}
        {(phase === 'countdown' || phase === 'racing') && 'THREADS RACING LIVE!'}
        {phase === 'done' && 'RACE COMPLETE!'}
      </div>

      {/* SETUP PANEL */}
      {phase === 'setup' && (
        <div className="pixel-panel">
          <h2>GAME LOBBY SETUP</h2>

          <div className="fee-info">
            <div className="fee-badge">
              ENTRY FEE / PLAYER
              <span>₹{entranceFee}</span>
            </div>
            <div className="fee-badge">
              WINNER PRIZE POOL
              <span>{previewCount >= 2 ? `₹${previewPool}` : '₹300 x N'}</span>
            </div>
          </div>

          {nameInputs.length === 0 ? (
            <>
              <label className="pixel-label">NO. OF PARTICIPANTS (2 - 8)</label>
              <input
                className="pixel-input"
                type="number"
                min="2"
                max="8"
                value={numPlayers}
                onChange={e => setNumPlayers(e.target.value)}
                onKeyDown={e => e.key === 'Enter' && handleNumSubmit()}
                placeholder="E.g. 4"
              />

              <label className="pixel-label">ENTRANCE FEE (₹)</label>
              <input
                className="pixel-input"
                type="number"
                min="50"
                step="50"
                value={entranceFee}
                onChange={e => setEntranceFee(Math.max(1, parseInt(e.target.value, 10) || 300))}
              />

              <button className="pixel-btn btn-green" onClick={handleNumSubmit}>
                NEXT: PLAYER NAMES &gt;
              </button>
            </>
          ) : (
            <>
              <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 12 }}>
                <span className="pixel-label" style={{ marginBottom: 0 }}>
                  ENTER {nameInputs.length} PARTICIPANT NAMES:
                </span>
                <button
                  className="pixel-btn btn-blue"
                  style={{ fontSize: 8, padding: '6px 10px' }}
                  onClick={handleFillDemoNames}
                >
                  AUTO-FILL
                </button>
              </div>

              {nameInputs.map((name, i) => (
                <div key={i} style={{ display: 'flex', alignItems: 'center', gap: 10, marginBottom: 10 }}>
                  <span style={{ color: HORSE_STYLES[i].jockey, fontSize: 10, minWidth: 28 }}>
                    #{i + 1}
                  </span>
                  <input
                    className="pixel-input"
                    style={{ marginBottom: 0, flex: 1 }}
                    placeholder={`PLAYER ${i + 1} NAME`}
                    value={name}
                    onChange={e => {
                      const val = e.target.value
                      setNameInputs(prev => prev.map((x, idx) => (idx === i ? val : x)))
                    }}
                  />
                </div>
              ))}

              <div style={{ display: 'flex', gap: 12, marginTop: 14, flexWrap: 'wrap' }}>
                <button className="pixel-btn btn-green" onClick={handleSetupGame}>
                  ENTER TRACK!
                </button>
                <button className="pixel-btn btn-blue" onClick={() => setNameInputs([])}>
                  &lt; BACK
                </button>
              </div>
            </>
          )}

          {error && <div style={{ color: '#FF6B6B', fontSize: 9, marginTop: 14 }}>{error}</div>}
        </div>
      )}

      {/* PRE-RACE BRIEFING */}
      {phase === 'ready' && gameInfo && (
        <div className="pixel-panel" style={{ maxWidth: 960 }}>
          <h2>PARTICIPANTS &amp; JAVA THREADS READY</h2>
          <div className="fee-info">
            <div className="fee-badge">PARTICIPANTS<span>{horses.length}</span></div>
            <div className="fee-badge">ENTRANCE FEE<span>₹{gameInfo.entranceFee}</span></div>
            <div className="fee-badge" style={{ borderColor: '#4ADE80' }}>
              WINNER PRIZE<span>₹{gameInfo.prize}</span>
            </div>
          </div>

          <ul className="player-list">
            {horses.map((h, i) => (
              <li key={h.id}>
                <span style={{ color: '#FFD700' }}>LANE {i + 1}</span>
                <span style={{ color: HORSE_STYLES[i % HORSE_STYLES.length].jockey }}>{h.playerName}</span>
                <span className="thread-tag">{h.threadName}</span>
              </li>
            ))}
          </ul>

          <div style={{ display: 'flex', gap: 12, flexWrap: 'wrap' }}>
            <button className="pixel-btn btn-gold" onClick={handleStartRace}>
              START RACE!
            </button>
            <button className="pixel-btn btn-red" onClick={handleReset}>
              RESET
            </button>
          </div>
          {error && <div style={{ color: '#FF6B6B', fontSize: 9, marginTop: 14 }}>{error}</div>}
        </div>
      )}

      {/* RACETRACK ARENA */}
      {(phase === 'ready' || phase === 'countdown' || phase === 'racing' || phase === 'done') && horses.length > 0 && (
        <RaceTrack
          horses={horses}
          winnerId={winnerId}
          gallopFrame={gallopFrame}
          isRacing={phase === 'racing'}
          prize={gameInfo?.prize}
          elapsedMs={elapsedMs}
        />
      )}

      {/* LIVE LOG */}
      {(phase === 'racing' || phase === 'done') && (
        <div className="pixel-panel" style={{ maxWidth: 960 }}>
          <h2>THREAD RACE LOG</h2>
          {log.map((entry, i) => (
            <div key={i} style={{ color: '#A3FFB0', fontSize: 8, marginBottom: 6 }}>
              &gt; {entry}
            </div>
          ))}
          {phase === 'done' && (
            <button className="pixel-btn btn-gold" style={{ marginTop: 10 }} onClick={handleReset}>
              NEW RACE
            </button>
          )}
        </div>
      )}

      {/* 3-2-1-GO COUNTDOWN */}
      {phase === 'countdown' && countdownText && (
        <div className="countdown-overlay">
          <div className="countdown-text" key={countdownText}>{countdownText}</div>
        </div>
      )}

      {/* WINNER POPUP */}
      {phase === 'done' && winner && (
        <WinnerScreen
          winner={winner.name}
          prize={winner.prize}
          standings={standings}
          onPlayAgain={handleReset}
        />
      )}
    </div>
  )
}
