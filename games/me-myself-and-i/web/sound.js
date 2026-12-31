// Small synthesised sounds, so the game needs no audio files.

const sound = (() => {
  let audio = null
  let on = true

  // Browsers only allow sound after a key press or tap.
  function wake() {
    if (!audio && window.AudioContext) audio = new AudioContext()
    if (audio?.state === 'suspended') audio.resume()
  }

  // One note that slides from `from` to `to` hertz.
  function note(type, from, to, seconds, volume, delay = 0) {
    if (!audio || !on) return
    const start = audio.currentTime + delay
    const tone = audio.createOscillator()
    const gain = audio.createGain()
    tone.type = type
    tone.frequency.setValueAtTime(from, start)
    tone.frequency.exponentialRampToValueAtTime(to, start + seconds)
    gain.gain.setValueAtTime(volume, start)
    gain.gain.exponentialRampToValueAtTime(0.001, start + seconds)
    tone.connect(gain).connect(audio.destination)
    tone.start(start)
    tone.stop(start + seconds)
  }

  const tune = (notes, gap, type, volume) =>
    notes.forEach((hertz, i) => note(type, hertz, hertz, gap * 2.2, volume, i * gap))

  return {
    wake,
    setOn(value) { on = value },
    step: () => note('triangle', 210, 150, 0.06, 0.12),
    arrive: () => note('sine', 260, 780, 0.18, 0.1),
    star: (i) => note('triangle', [784, 988, 1319][i], [784, 988, 1319][i], 0.35, 0.16, 0.4 + i * 0.22),
    wait: () => note('sine', 500, 480, 0.04, 0.05),
    hurry: () => note('square', 880, 860, 0.05, 0.05),
    bump: () => note('square', 120, 60, 0.12, 0.12),
    open() {
      note('square', 220, 440, 0.1, 0.07)
      note('triangle', 440, 660, 0.12, 0.12, 0.07)
    },
    shut: () => note('sawtooth', 200, 60, 0.16, 0.12),
    quack() {
      note('sawtooth', 620, 340, 0.1, 0.12)
      note('sawtooth', 560, 280, 0.14, 0.12, 0.12)
    },
    chute: () => note('sine', 900, 160, 0.35, 0.15),
    zap() {
      note('sawtooth', 1400, 70, 0.4, 0.14)
      note('square', 90, 50, 0.4, 0.1)
    },
    rewind() {
      note('sawtooth', 180, 1500, 0.8, 0.06)
      note('sine', 300, 1900, 0.8, 0.1)
    },
    win: () => tune([523, 659, 784, 1047, 784, 1047], 0.1, 'triangle', 0.18),
    lose: () => tune([392, 370, 349, 262], 0.2, 'sawtooth', 0.08),
  }
})()
