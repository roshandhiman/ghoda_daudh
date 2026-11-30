const url = name => import.meta.env.BASE_URL + 'audio/' + name + '.mp3'

class RaceAudio {
  enabled = false
  racing = false
  context = null
  loads = new Map()
  loops = new Map()

  setEnabled(enabled) {
    this.enabled = enabled
    if (enabled) {
      const AudioContext = window.AudioContext || window.webkitAudioContext
      if (!AudioContext) return
      this.context ??= new AudioContext()
      this.context.resume().catch(() => {})
    }
    this.sync()
  }

  setRacing(racing) {
    this.racing = racing
    this.sync()
  }

  sync() {
    if (!this.context) return
    this.setLoop('race-theme', this.enabled, this.racing ? .23 : .18)
    this.setLoop('hoofbeats', this.enabled && this.racing, .53)
  }

  setLoop(name, playing, volume) {
    const current = this.loops.get(name)
    if (!playing) {
      if (current) {
        const now = this.context.currentTime
        current.gain.gain.setTargetAtTime(0, now, .06)
        current.source.stop(now + .28)
        this.loops.delete(name)
      }
      return
    }
    if (current) {
      current.gain.gain.setTargetAtTime(volume, this.context.currentTime, .15)
      return
    }
    if (this.loads.has(name)) {
      this.loads.get(name).then(buffer => this.startLoopIfActive(name, buffer)).catch(() => {})
      return
    }
    const load = fetch(url(name)).then(response => {
      if (!response.ok) throw new Error('Audio request failed')
      return response.arrayBuffer()
    }).then(bytes => this.context.decodeAudioData(bytes))
    this.loads.set(name, load)
    load.then(buffer => this.startLoopIfActive(name, buffer)).catch(() => this.loads.delete(name))
  }

  startLoopIfActive(name, buffer) {
    if (this.loops.has(name) || !this.enabled || (name === 'hoofbeats' && !this.racing)) return
    const volume = name === 'hoofbeats' ? .53 : this.racing ? .23 : .18
    const source = this.context.createBufferSource()
    const gain = this.context.createGain()
    source.buffer = buffer
    source.loop = true
    if (name === 'hoofbeats') source.playbackRate.value = .88
    gain.gain.value = 0
    source.connect(gain).connect(this.context.destination)
    gain.gain.setTargetAtTime(volume, this.context.currentTime, .16)
    source.onended = () => {
      source.disconnect()
      gain.disconnect()
    }
    source.start()
    this.loops.set(name, { source, gain })
  }

  signal(frequency, delay = 0, duration = .22) {
    if (!this.enabled || !this.context) return
    const start = this.context.currentTime + delay
    const oscillator = this.context.createOscillator()
    const gain = this.context.createGain()
    oscillator.type = 'triangle'
    oscillator.frequency.value = frequency
    gain.gain.setValueAtTime(.001, start)
    gain.gain.exponentialRampToValueAtTime(.085, start + .025)
    gain.gain.exponentialRampToValueAtTime(.001, start + duration)
    oscillator.connect(gain).connect(this.context.destination)
    oscillator.start(start)
    oscillator.stop(start + duration)
    oscillator.onended = () => {
      oscillator.disconnect()
      gain.disconnect()
    }
  }

  countdown(go) {
    this.signal(go ? 784 : 392, 0, go ? .38 : .2)
    if (go) this.signal(1175, .08, .35)
  }

  finish() {
    const notes = [523, 659, 784, 1047]
    notes.forEach((note, i) => this.signal(note, i * .115, .39))
  }
}

export const raceAudio = new RaceAudio()
