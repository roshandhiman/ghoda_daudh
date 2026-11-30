/**
 * Retro 8-bit Chiptune BGM & Arcade SFX Synthesizer using Web Audio API.
 * Zero external audio files required — works offline in any modern browser.
 */
class ArcadeAudio {
  constructor() {
    this.ctx = null
    this.bgmPlaying = false
    this.timerId = null
    this.stepIndex = 0
  }

  ensureContext() {
    if (!this.ctx) {
      const AudioCtx = window.AudioContext || window.webkitAudioContext
      this.ctx = new AudioCtx()
    }
    if (this.ctx.state === 'suspended') {
      this.ctx.resume()
    }
    return this.ctx
  }

  playTone(freq, duration, type = 'square', volume = 0.08, delay = 0) {
    if (!freq) return
    const ctx = this.ensureContext()
    const t = ctx.currentTime + delay
    const osc = ctx.createOscillator()
    const gain = ctx.createGain()

    osc.type = type
    osc.frequency.setValueAtTime(freq, t)
    gain.gain.setValueAtTime(volume, t)
    gain.gain.exponentialRampToValueAtTime(0.001, t + duration)

    osc.connect(gain)
    gain.connect(ctx.destination)
    osc.start(t)
    osc.stop(t + duration)
  }

  // Fast upbeat arcade derby chiptune loop (lead + bass)
  startBGM() {
    if (this.bgmPlaying) return
    this.ensureContext()
    this.bgmPlaying = true
    this.stepIndex = 0

    // Catchy William Tell / arcade gallop inspired 16-bit loop
    const lead = [
      392, 392, 392, 523, 659, 523, 392, 0,
      392, 392, 392, 523, 659, 784, 659, 0,
      784, 784, 659, 523, 587, 523, 440, 392,
      523, 587, 659, 784, 880, 784, 523, 0,
    ]
    const bass = [
      131, 0, 196, 0, 131, 0, 196, 0,
      131, 0, 196, 0, 165, 0, 196, 0,
      175, 0, 131, 0, 147, 0, 196, 0,
      131, 0, 196, 0, 262, 0, 131, 0,
    ]

    const stepMs = 145
    const tick = () => {
      if (!this.bgmPlaying) return
      const i = this.stepIndex % lead.length
      if (lead[i]) this.playTone(lead[i], 0.12, 'square', 0.05)
      if (bass[i]) this.playTone(bass[i], 0.13, 'triangle', 0.07)
      this.stepIndex++
      this.timerId = setTimeout(tick, stepMs)
    }
    tick()
  }

  stopBGM() {
    this.bgmPlaying = false
    if (this.timerId) {
      clearTimeout(this.timerId)
      this.timerId = null
    }
  }

  toggleBGM() {
    if (this.bgmPlaying) {
      this.stopBGM()
      return false
    } else {
      this.startBGM()
      return true
    }
  }

  playBlip() {
    this.playTone(660, 0.07, 'square', 0.08)
  }

  playCountdown(go = false) {
    if (go) {
      this.playTone(880, 0.14, 'square', 0.11, 0)
      this.playTone(1174, 0.28, 'square', 0.12, 0.1)
    } else {
      this.playTone(440, 0.14, 'square', 0.09)
    }
  }

  playWinFanfare() {
    const notes = [
      [523, 0.12, 0.0],
      [659, 0.12, 0.12],
      [784, 0.12, 0.24],
      [1047, 0.25, 0.36],
      [784, 0.12, 0.62],
      [1047, 0.45, 0.74],
    ]
    notes.forEach(([f, d, delay]) => this.playTone(f, d, 'square', 0.11, delay))
  }
}

export const arcadeAudio = new ArcadeAudio()
