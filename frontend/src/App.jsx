import { useEffect, useState } from 'react'
import RaceScene, { SILKS } from './track/RaceScene'
import { useRace } from './engine/useRace'
import { raceAudio } from './sound/raceAudio'

const demoNames = ['Blitz', 'Thunder', 'Atlas', 'Rocket', 'Comet', 'Nitro', 'Flash', 'Ember']
const whole = new Intl.NumberFormat('en-IN', { maximumFractionDigits: 0 })
const rupees = amount => `₹${whole.format(amount)}`
const seconds = duration => `${(duration / 1000).toFixed(2)} s`

function Lane({ lane }) {
  return <span className="lane" style={{ '--silk': SILKS[lane - 1].silk }}>{lane}</span>
}

function Setup({ fieldSize, setFieldSize, fee, setFee, onEnter, busy }) {
  const [names, setNames] = useState([])
  const [error, setError] = useState('')

  function handleSubmit(event) {
    event.preventDefault()
    setError('')
    if (!names.length) {
      setNames(Array.from({ length: fieldSize }, () => ''))
      return
    }
    const cleanNames = names.map(name => name.trim())
    if (cleanNames.some(name => !name)) {
      setError('Enter a name for each rider.')
      return
    }
    onEnter(cleanNames)
  }

  return (
    <form className="panel-content" onSubmit={handleSubmit}>
      <p className="eyebrow">Race lobby</p>
      <h2>{names.length ? 'Name the riders' : 'Set the field'}</h2>
      <p className="panel-intro">{names.length ? 'Assign a rider to each lane.' : 'Choose your riders and set the entry fee.'}</p>
      {names.length ? (
        <>
          <div className="field-caption">
            <span>Rider names</span>
            <button className="text-button" type="button" onClick={() => setNames(demoNames.slice(0, fieldSize))}>Auto-fill</button>
          </div>
          <div className="rider-fields">
            {names.map((name, index) => (
              <label key={index} className="rider-field">
                <Lane lane={index + 1} />
                <input
                  value={name} maxLength={24} placeholder={`Rider ${index + 1}`}
                  aria-label={`Rider ${index + 1}`} required
                  onChange={event => setNames(names.map((value, i) => i === index ? event.target.value : value))}
                />
              </label>
            ))}
          </div>
        </>
      ) : (
        <>
          <fieldset className="number-field">
            <legend>Riders</legend>
            <div className="number-choices">
              {demoNames.slice(1).map((_, index) => index + 2).map(number => (
                <button
                  key={number} type="button" aria-pressed={fieldSize === number}
                  onClick={() => setFieldSize(number)}
                >{number}</button>
              ))}
            </div>
          </fieldset>
          <label className="fee-field">
            <span>Entry fee per rider</span>
            <span className="currency-field">
              <span aria-hidden="true">₹</span>
              <input type="number" min="1" max="999999" required value={fee} onChange={event => setFee(event.target.value)} />
            </span>
          </label>
        </>
      )}
      <div className="purse">
        <span>Winner’s purse</span>
        <strong>{rupees(fieldSize * Number(fee))}</strong>
      </div>
      {error && <p className="error" role="alert">{error}</p>}
      <button className="primary-button" disabled={busy} type="submit">
        {busy ? 'Preparing race…' : names.length ? 'Enter track' : 'Continue'} <span aria-hidden="true">→</span>
      </button>
      {names.length > 0 && <button className="text-button back-button" disabled={busy} type="button" onClick={() => setNames([])}>← Back to race setup</button>}
    </form>
  )
}

function RacePanel({ race }) {
  const { phase, horses, results } = race
  const finished = phase === 'done'
  const ready = phase === 'ready'
  const ordered = [...horses].sort((a, b) => ready ? a.lane - b.lane :
    Number(b.finished) - Number(a.finished) || (a.finished ? a.place - b.place : b.position - a.position))

  return (
    <div className="panel-content">
      <p className="eyebrow">{finished ? 'Official results' : ready ? 'Starting lineup' : 'Live standings'}</p>
      <h2>{finished ? `${results[0]?.playerName || 'Race'} wins` : ready ? 'At the gate' : 'The running order'}</h2>
      <p className="panel-intro">{race.race.mode === 'Java' ? 'Java race engine' : 'Browser race engine'} · {horses.length} riders</p>
      <ol className="lineup">
        {ordered.map((horse, index) => (
          <li key={horse.id}>
            <Lane lane={horse.lane} />
            <span>
              <strong>{horse.playerName}</strong>
              {ready && <small>{horse.threadName}</small>}
              {!ready && !finished && <span className="runner-progress" style={{ '--silk': SILKS[horse.lane - 1].silk }}>
                <span style={{ width: `${horse.position}%` }} />
              </span>}
            </span>
            <small className="place">{finished ? seconds(results[index]?.elapsedMs || 0) : !ready && `#${index + 1}`}</small>
          </li>
        ))}
      </ol>
      <div className="purse"><span>Winner’s purse</span><strong>{rupees(race.race.prize)}</strong></div>
      {ready && (
        <>
          <button className="primary-button" type="button" disabled={race.busy} onClick={race.start}>
            Start race <span aria-hidden="true">→</span>
          </button>
          <button className="text-button back-button" type="button" disabled={race.busy} onClick={race.reset}>Edit race setup</button>
        </>
      )}
      {finished && (
        <button className="primary-button" type="button" disabled={race.busy} onClick={race.reset}>
          {race.busy ? 'Resetting…' : 'New race'} <span aria-hidden="true">→</span>
        </button>
      )}
    </div>
  )
}

function TrackInfo({ race }) {
  const leader = race.horses.reduce((best, horse) => !best || horse.position > best.position ? horse : best, null)
  const covered = Math.round((leader?.position || 0) * 10)
  const started = race.phase === 'racing' || race.phase === 'done'

  return (
    <div className="track-info">
      <div><span>Distance</span><strong>1,000 m</strong></div>
      <div><span>Surface</span><strong>Dirt</strong></div>
      <div><span>{started ? 'Remaining' : 'Riders'}</span><strong>{started ? `${whole.format(1000 - covered)} m` : race.horses.length || '2–8'}</strong></div>
      <div><span>Race time</span><strong>{started ? seconds(race.elapsed) : '—'}</strong></div>
      {race.horses.length > 0 && <div className="course-progress" role="progressbar" aria-label="Leader’s race distance" aria-valuenow={covered} aria-valuemax={1000}>
        <span style={{ width: `${covered / 10}%` }} />
      </div>}
    </div>
  )
}

export default function App() {
  const race = useRace()
  const [fieldSize, setFieldSize] = useState(4)
  const [fee, setFee] = useState('300')
  const [aerial, setAerial] = useState(false)
  const [sound, setSound] = useState(null)
  const active = race.phase === 'racing'
  const phaseLabel = { setup: 'Course preview', ready: 'At the gate', countdown: 'Race starting', racing: 'Live race', done: 'Race complete' }[race.phase]

  useEffect(() => () => raceAudio.setEnabled(false), [])

  const handleSound = enabled => {
    setSound(enabled)
    raceAudio.setEnabled(enabled)
  }

  return (
    <>
      <header className="masthead">
        <div className="shell header-inner">
          <div className="wordmark"><span className="horseshoe" aria-hidden="true" />Ghoda Daudh</div>
          <button className="quiet-button sound-button" type="button" aria-pressed={sound === true} onClick={() => handleSound(!sound)}>
            <span aria-hidden="true">{sound ? '♪' : '♫'}</span> Sound {sound ? 'on' : 'off'}
          </button>
        </div>
      </header>

      <main className="shell main">
        <div className="course-heading">
          <div>
            <p className="eyebrow heading-kicker">Meadow Park Racecourse</p>
            <h1>The Derby<span>.</span></h1>
          </div>
          <p className="status"><i className={active ? 'live' : ''} />{phaseLabel}</p>
        </div>
        <div className="race-layout">
          <section className="course-card" aria-label="Meadow Park racecourse">
            <div className="course-view">
              <RaceScene horses={race.horses} racing={active} aerial={aerial} />
              <div className="course-tools">
                <span>{aerial && race.horses.length ? 'Overhead view' : 'Trackside view'}</span>
                {race.horses.length > 0 && <button className="quiet-button" type="button" aria-pressed={aerial} onClick={() => setAerial(!aerial)}>
                  {aerial ? 'Trackside camera' : 'Overhead camera'}
                </button>}
              </div>
              {race.countdown && <div className="countdown" role="status"><strong key={race.countdown}>{race.countdown}</strong></div>}
            </div>
            <TrackInfo race={race} />
          </section>

          <aside className="race-panel" aria-label="Race controls and standings">
            {race.phase === 'setup' ? (
              <Setup fieldSize={fieldSize} setFieldSize={setFieldSize} fee={fee} setFee={setFee} busy={race.busy}
                onEnter={names => {
                  if (sound === null) handleSound(true)
                  setAerial(false)
                  race.prepare(names, Number(fee))
                }}
              />
            ) : <RacePanel race={race} />}
            {race.error && <p className="error panel-error" role="alert">{race.error}</p>}
          </aside>
        </div>
        <footer className="footer">
          <span>Ghoda Daudh</span>
          <a href={import.meta.env.BASE_URL + 'credits.txt'} target="_blank" rel="noreferrer">Asset credits ↗</a>
        </footer>
      </main>
    </>
  )
}
