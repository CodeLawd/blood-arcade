// Draws the board: discs that fall and bounce, the disc in your hand, and the ending.

const FACE = `<svg viewBox="0 0 40 40" aria-hidden="true">
  <path d="M10 12v5M29 12v5"/>
  <path class="smirk" d="M10 27q12 5 20 -4"/>
  <path class="open" d="M8 24h24q-2 11 -12 11t-12 -11z"/>
  <path class="sad" d="M10 32q10 -9 20 0"/>
</svg>`

const calm = matchMedia('(prefers-reduced-motion: reduce)')
const wait = ms => new Promise(resolve => setTimeout(resolve, ms))

const board = {
  element: document.getElementById('board'),
  layer: document.getElementById('discs'),
  ghost: document.getElementById('ghost'),
  glow: document.getElementById('glow'),
  /** Disc elements in the order they were played. */
  discs: [],

  cellSize() {
    return this.layer.clientWidth / 7
  },

  /** Adds a disc and lets it fall. Resolves when it first lands. */
  async drop(col, row, owner) {
    const disc = document.createElement('div')
    disc.className = `disc ${owner}`
    disc.style.setProperty('--col', col)
    disc.style.setProperty('--row', row)
    if (owner === 'robot') disc.innerHTML = FACE
    this.layer.append(disc)
    this.discs.push(disc)

    const cells = 6 - row
    if (!calm.matches) {
      const { frames, duration, landing } = fall(cells * this.cellSize())
      disc.animate(frames, { duration })
      await wait(landing)
      this.element.animate([{ transform: `translateY(${2 + cells * 0.6}px)` }, { transform: 'none' }], 130)
    }
    sound.thud(0.4 + cells / 10)
  },

  /** Takes back the last disc. */
  lift() {
    const disc = this.discs.pop()
    if (calm.matches) return disc.remove()
    const up = { transform: 'translateY(-60%)', opacity: 0 }
    disc.animate([{}, up], { duration: 160, fill: 'forwards' }).finished.then(() => disc.remove())
  },

  /** Opens the bottom: every disc falls out. */
  async empty() {
    this.element.classList.remove('over', 'laughing', 'crying')
    this.point(null)
    const old = this.discs
    this.discs = []
    if (!old.length) return
    if (!calm.matches) {
      const out = { transform: `translateY(${this.cellSize() * 7}px)` }
      for (const disc of old) {
        const delay = Math.random() * 120
        disc.animate([{}, out], { duration: 420, delay, easing: 'cubic-bezier(.5,0,.9,.5)', fill: 'forwards' })
      }
      sound.tone({ from: 300, to: 70, length: 0.4, volume: 0.1 })
      await wait(540)
    }
    old.forEach(disc => disc.remove())
  },

  /** Holds your disc above a column, or hides it with `null`. */
  hold(col, { waiting = false } = {}) {
    this.ghost.classList.toggle('on', col !== null)
    this.ghost.classList.toggle('waiting', waiting)
    if (col !== null) this.ghost.style.setProperty('--col', col)
  },

  refuse() {
    this.ghost.classList.remove('refuse', 'waiting')
    void this.ghost.offsetWidth // Restarts the animation.
    this.ghost.classList.add('refuse')
    sound.refuse()
  },

  /** Lights a column for a hint, or none with `null`. */
  point(col) {
    this.glow.classList.toggle('on', col !== null)
    if (col !== null) this.glow.style.setProperty('--col', col)
  },

  /** Shows the winning line. `line` has a bit for each cell: `7 * column + row`. */
  finish(line, mood) {
    let n = 0
    for (const disc of this.discs) {
      const cell = 7 * Number(disc.style.getPropertyValue('--col')) + Number(disc.style.getPropertyValue('--row'))
      if (!(line >> BigInt(cell) & 1n)) continue
      disc.classList.add('winner')
      disc.style.setProperty('--n', n)
      n += 1
    }
    if (line) this.element.classList.add('over')
    if (mood) this.element.classList.add(mood)
  },

  celebrate() {
    if (calm.matches) return
    const box = this.element.getBoundingClientRect()
    const colours = ['#ff5640', '#f3f6df', '#cfeeb4', '#17644f']
    for (let i = 0; i < 70; i += 1) {
      const dot = document.createElement('i')
      dot.className = 'confetti'
      dot.style.background = colours[i % colours.length]
      dot.style.left = `${box.left + box.width / 2}px`
      dot.style.top = `${box.top + 20}px`
      document.body.append(dot)
      const x = (Math.random() - 0.5) * box.width * 1.7
      const up = -80 - Math.random() * 220
      const down = window.innerHeight - box.top + 40
      const frames = [
        { transform: 'none', easing: 'cubic-bezier(.1,.6,.5,1)' },
        { transform: `translate(${x * 0.6}px, ${up}px)`, offset: 0.35, easing: 'cubic-bezier(.5,0,.9,.6)' },
        { transform: `translate(${x}px, ${down}px)` },
      ]
      dot.animate(frames, 1500 + Math.random() * 900).finished.then(() => dot.remove())
    }
  },
}

/** Key frames for falling `height` pixels under gravity, with two small bounces. */
function fall(height) {
  const gravity = 0.0062 // Pixels per millisecond, squared.
  const down = 'cubic-bezier(.33,0,.67,.33)'
  const up = 'cubic-bezier(.33,.67,.67,1)'
  const landing = Math.sqrt(2 * height / gravity)
  const steps = [{ time: 0, y: -height, easing: down }, { time: landing, y: 0, easing: up }]
  let time = landing
  for (const bounce of [height * 0.09, height * 0.018]) {
    const half = Math.sqrt(2 * bounce / gravity)
    steps.push({ time: time + half, y: -bounce, easing: down }, { time: time + 2 * half, y: 0, easing: up })
    time += 2 * half
  }
  const frames = steps.map(step => ({
    offset: step.time / time,
    transform: `translateY(${step.y}px)`,
    easing: step.easing,
  }))
  return { frames, duration: time, landing }
}
