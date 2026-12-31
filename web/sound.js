// Every sound is made here from simple tones; there are no audio files.

const sound = {
  muted: localStorage.getItem('smirk-muted') === 'yes',
  context: null,

  /** One tone that slides from `from` to `to` hertz. */
  tone({ from, to = from, at = 0, length = 0.12, type = 'triangle', volume = 0.14 }) {
    if (this.muted) return
    this.context ??= new AudioContext()
    if (this.context.state === 'suspended') this.context.resume()
    const start = this.context.currentTime + at
    const oscillator = this.context.createOscillator()
    const gain = this.context.createGain()
    oscillator.type = type
    oscillator.frequency.setValueAtTime(from, start)
    oscillator.frequency.exponentialRampToValueAtTime(to, start + length)
    gain.gain.setValueAtTime(0.0001, start)
    gain.gain.exponentialRampToValueAtTime(volume, start + 0.008)
    gain.gain.exponentialRampToValueAtTime(0.0001, start + length)
    oscillator.connect(gain).connect(this.context.destination)
    oscillator.start(start)
    oscillator.stop(start + length)
  },

  /** A disc landing. Harder hits are louder and lower. */
  thud(strength) {
    this.tone({ from: 190, to: 55, length: 0.16, type: 'sine', volume: 0.45 * strength })
    this.tone({ from: 900, to: 240, length: 0.035, type: 'square', volume: 0.09 * strength })
  },

  /** The robot talks in blips. */
  speak(mood) {
    const pitch = { smug: 330, think: 280, shock: 620, nervous: 540, laugh: 420, dead: 170 }[mood]
    for (let i = 0; i < 4; i += 1) {
      const from = pitch * (0.85 + Math.random() * 0.4)
      this.tone({ from, to: from * 1.1, at: i * 0.07, length: 0.055, type: 'square', volume: 0.035 })
    }
  },

  laugh() {
    for (let i = 0; i < 6; i += 1) {
      this.tone({ from: 520 - i * 35, to: 330 - i * 25, at: 0.15 + i * 0.14, length: 0.11, type: 'square', volume: 0.06 })
    }
  },

  fanfare() {
    const notes = [523, 659, 784, 1047, 784, 1047]
    notes.forEach((from, i) => this.tone({ from, at: i * 0.11, length: i === 5 ? 0.6 : 0.16, volume: 0.17 }))
    // The robot powers down underneath.
    this.tone({ from: 420, to: 50, at: 0.1, length: 1.3, type: 'sawtooth', volume: 0.05 })
  },

  shrug() {
    this.tone({ from: 392, length: 0.2 })
    this.tone({ from: 370, at: 0.22, length: 0.45 })
  },

  refuse() {
    this.tone({ from: 150, to: 110, length: 0.14, type: 'square', volume: 0.06 })
  },

  toggle() {
    this.muted = !this.muted
    localStorage.setItem('smirk-muted', this.muted ? 'yes' : 'no')
  },
}
