// Every sound is a few synthesised notes, so there are no audio files.

const Sound = {
  muted: false,
  context: null,

  // One note: pitch in Hz, when to start in seconds, length, wave shape, end pitch, loudness.
  note(pitch, start = 0, length = .15, wave = 'triangle', end = pitch, volume = .12) {
    if (this.muted) return
    try {
      this.context ??= new AudioContext()
      if (this.context.state === 'suspended') this.context.resume()
      const time = this.context.currentTime + start
      const tone = this.context.createOscillator()
      const gain = this.context.createGain()
      tone.type = wave
      tone.frequency.setValueAtTime(pitch, time)
      tone.frequency.exponentialRampToValueAtTime(end, time + length)
      gain.gain.setValueAtTime(volume, time)
      gain.gain.exponentialRampToValueAtTime(.001, time + length)
      tone.connect(gain).connect(this.context.destination)
      tone.start(time)
      tone.stop(time + length)
    } catch {
      // No audio on this device. The game works without it.
    }
  },

  pick() { this.note(520, 0, .07, 'triangle', 700) },
  place() { this.note(190, 0, .13, 'square', 85, .1); this.note(760, .03, .08) },
  turn() { this.note(420, 0, .09, 'triangle', 620) },
  refuse() { this.note(170, 0, .16, 'sawtooth', 110, .06) },

  nightfall() {
    for (const [i, pitch] of [196, 147, 98].entries()) this.note(pitch, i * .24, 1, 'sine', pitch * .98, .22)
  },

  // Tiptoe bass line: one note per beat of the staff's six-beat loop.
  tiptoe(beat) {
    this.note([110, 131, 147, 156, 147, 131][beat % 6], 0, .13, 'triangle', undefined, .16)
  },

  zap(count) {
    const pitch = 500 + (count % 14) * 55
    this.note(pitch, 0, .12, 'square', pitch * .4, .035)
  },

  loot() { for (const [i, pitch] of [988, 1319, 1760].entries()) this.note(pitch, i * .07, .3) },
  alarm() { for (let i = 0; i < 4; i++) this.note(i % 2 ? 660 : 880, i * .13, .12, 'square', undefined, .05) },
  blink() { this.note(1200, 0, .3, 'sine', 300, .08) },

  laugh() {
    for (let i = 0; i < 6; i++) {
      this.note(430 - i * 28, i * .13, .1, 'sawtooth', 300 - i * 22, .07)
    }
  },

  win() {
    const tune = [523, 659, 784, 1047, 784, 1047, 1319]
    for (const [i, pitch] of tune.entries()) this.note(pitch, i * .11, i === 6 ? .8 : .2, 'triangle', undefined, .16)
  },
}
