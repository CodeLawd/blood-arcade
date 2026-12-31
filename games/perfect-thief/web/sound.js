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
  refuse() { this.note(150, 0, .1, 'triangle', 100, .1) },

  // Tiptoe bass line: every step plays the next note, so your walking makes the music.
  step(count, alarmed) {
    const calm = [110, 131, 147, 156, 147, 131, 110, 98]
    const tense = [147, 175, 147, 208, 147, 175, 220, 208]
    this.note((alarmed ? tense : calm)[count % 8], 0, .16, 'triangle', undefined, .18)
    if (alarmed && count % 2) this.note(880, 0, .05, 'square', undefined, .015)
  },

  // The museum pops up out of the ground.
  rise() { for (let i = 0; i < 7; i++) this.note(196 * 1.19 ** i, i * .07, .12, 'triangle', 220 * 1.19 ** i, .05) },
  phew() { this.note(700, 0, .16, 'sine', 1100, .06); this.note(1100, .1, .2, 'sine', 600, .05) },
  star(i) { this.note([784, 988, 1319][i], .4 + i * .22, .35, 'triangle', undefined, .16) },

  rustle() { for (let i = 0; i < 3; i++) this.note(2400 - i * 500, i * .03, .04, 'sawtooth', 900, .02) },
  item() { for (const [i, pitch] of [784, 1175].entries()) this.note(pitch, i * .08, .2) },
  loot() { for (const [i, pitch] of [659, 988, 1319, 1760].entries()) this.note(pitch, i * .07, .35) },
  bonk() { this.note(320, 0, .35, 'sine', 90, .35); this.note(1100, 0, .5, 'triangle', 1060, .14) },
  power(on) { this.note(on ? 90 : 420, 0, .35, 'sawtooth', on ? 420 : 60, .07) },
  rewind() { this.note(300, 0, .16, 'sine', 900, .1) },

  // Somebody saw you.
  alarm() { for (let i = 0; i < 4; i++) this.note(i % 2 ? 740 : 988, i * .13, .13, 'square', undefined, .045) },

  caught() {
    this.note(880, 0, .1, 'square', 1200, .06)
    for (const [i, pitch] of [392, 370, 349, 262].entries()) this.note(pitch, .2 + i * .15, .2, 'sawtooth', pitch * .96, .06)
  },

  win() {
    const tune = [523, 659, 784, 1047, 784, 1047, 1319]
    for (const [i, pitch] of tune.entries()) this.note(pitch, i * .11, i === 6 ? .8 : .2, 'triangle', undefined, .16)
  },
}
