// The board in 3D: discs that fall and bounce, the disc in your hand, and the ending. One unit is
// one cell; column 0, row 0 is at the bottom left, and discs live between the two plates at z = 0.

const { part, group, ball, box, pill, drum, ring, line, glow, paint, approach, calm } = Stage
const wait = ms => new Promise(resolve => setTimeout(resolve, ms))

const RIM = 0.14
const HOLE = 0.4
const GRAVITY = 46
const BOUNCE = 0.32
const HELD = 6.75 // how high you hold a disc
const PARTY = ['#ff5640', '#f3f6df', '#cfeeb4', '#17644f', '#ffd23f']

/** A plate with 42 holes. */
function plate(thick) {
  const [left, right, low, high, r] = [-RIM, 7 + RIM, -RIM, 6 + RIM, 0.36]
  const shape = new THREE.Shape()
  shape.moveTo(left + r, low)
  shape.lineTo(right - r, low)
  shape.quadraticCurveTo(right, low, right, low + r)
  shape.lineTo(right, high - r)
  shape.quadraticCurveTo(right, high, right - r, high)
  shape.lineTo(left + r, high)
  shape.quadraticCurveTo(left, high, left, high - r)
  shape.lineTo(left, low + r)
  shape.quadraticCurveTo(left, low, left + r, low)
  for (let col = 0; col < 7; col += 1) {
    for (let row = 0; row < 6; row += 1) {
      const hole = new THREE.Path()
      hole.absarc(col + 0.5, row + 0.5, HOLE, 0, Math.PI * 2, true)
      shape.holes.push(hole)
    }
  }
  return new THREE.ExtrudeGeometry(shape, {
    depth: thick, curveSegments: 20, bevelThickness: 0.035, bevelSize: 0.03, bevelSegments: 3,
  })
}

/** Every robot disc has a little face that joins in when the game ends. */
function discFace(disc) {
  const ink = '#0f4a3a'
  for (const side of [-1, 1]) part(disc, pill(0.028, 0.07), ink, [side * 0.12, 0.07, 0.115])
  const mouths = {
    smirk: line([[-0.13, -0.1, 0.115], [0.02, -0.14, 0.115], [0.15, -0.07, 0.115]], 0.022),
    laughing: line([[-0.14, -0.05, 0.115], [-0.08, -0.17, 0.115], [0.08, -0.17, 0.115], [0.14, -0.05, 0.115], [-0.14, -0.05, 0.115]], 0.026),
    crying: line([[-0.13, -0.16, 0.115], [0, -0.09, 0.115], [0.13, -0.16, 0.115]], 0.022),
  }
  for (const [mood, shape] of Object.entries(mouths)) mouths[mood] = part(disc, shape, ink)
  return mood => {
    for (const name in mouths) mouths[name].visible = name === mood
  }
}

/** A disc for 'you' or the 'robot'. Its paint is its own, so it can fade by itself. */
function makeDisc(owner) {
  const root = group()
  const look = new THREE.MeshStandardMaterial({ color: owner === 'you' ? '#ff5640' : '#cfeeb4', roughness: 0.42 })
  part(root, drum(0.45, 0.45, 0.2, 48), look, [0, 0, 0], 1, [Math.PI / 2, 0, 0])
  const groove = look.clone()
  if (owner === 'you') groove.color.set('#cf3626')
  part(root, ring(owner === 'you' ? 0.25 : 0.36, 0.022), groove, [0, 0, 0.1])
  if (owner === 'you') part(root, ball, look, [0, 0, 0.08], [0.12, 0.12, 0.05])
  const face = owner === 'robot' ? discFace(root) : () => {}
  face('smirk')
  return { root, owner, face, looks: [look, groove] }
}

const board = {
  element: document.getElementById('board'),
  layer: document.getElementById('discs'),
  /** Discs in the order they were played, and those still leaving the board. */
  discs: [],
  leaving: [],
  /** The column lit by a hint, or null. */
  hinted: null,
  held: { col: null, waiting: false, refused: 0 },
  over: null,
  clock: 0,

  /** Builds the scene. Call once. */
  start() {
    this.stage = Stage.create(document.getElementById('scene'), {
      area: this.element, pitch: 5, tallPitch: 5, lens: 16, fill: 0.99, sun: [-5, 9, 12],
    })
    const { scene } = this.stage
    this.stage.sky.groundColor.set('#d8ecd6')
    this.stage.frame([-RIM, -RIM, -0.2], [7 + RIM, 6 + RIM, 0.3])
    this.body = group(scene)
    const front = part(this.body, plate(0.1), '#17644f', [0, 0, 0.16])
    front.receiveShadow = true
    part(this.body, box(7 + RIM * 2, 6 + RIM * 2, 0.12, 0.05), '#0a3429', [3.5, 3, -0.26])
    for (const x of [-RIM / 2, 7 + RIM / 2]) part(this.body, box(RIM, 5.7, 0.5, 0.04), '#125240', [x, 3, 0])
    part(this.body, box(6.7, RIM, 0.5, 0.04), '#125240', [3.5, -RIM / 2, 0])

    this.beam = part(this.body, new THREE.PlaneGeometry(1, 6), glow('#ffd23f', { opacity: 0 }), [0.5, 3, -0.18])
    this.shade = part(this.body, new THREE.PlaneGeometry(1, 6), glow('#ffffff', { opacity: 0 }), [0.5, 3, -0.185])
    this.hand = makeDisc('you').root
    this.handX = 3.5
    this.handSize = 0
    this.landing = part(this.body, ring(0.36, 0.03), glow('#ff8a78'), [0.5, 0.5, 0.02])
    this.rings = [0, 1, 2, 3, 4, 5, 6].map(() => {
      const mark = part(this.body, ring(HOLE + 0.04, 0.05), glow('#ffffff', { opacity: 1 }), [0, 0, 0.32])
      mark.visible = false
      return mark
    })
    this.jolt = new Stage.Spring(0, 420, 16)
    scene.add(this.hand)
  },

  heightOf(col) {
    return this.discs.filter(disc => disc.col === col).length
  },

  /** Adds a disc and lets it fall. Resolves when it first lands. */
  drop(col, row, owner) {
    const disc = makeDisc(owner)
    const fromHand = owner === 'you' && this.handSize > 0.5
    Object.assign(disc, {
      col, row, speed: 0, falling: true,
      x: fromHand ? this.handX : col + 0.5, y: owner === 'you' ? HELD : 6.5, z: owner === 'you' ? 0.85 : 0,
    })
    this.handSize = 0
    this.discs.push(disc)
    this.body.add(disc.root)
    if (calm) {
      Object.assign(disc, { x: col + 0.5, y: row + 0.5, z: 0, falling: false })
      sound.thud(0.5)
      return Promise.resolve()
    }
    return new Promise(resolve => { disc.landed = resolve })
  },

  /** Takes back the last disc. */
  lift() {
    const disc = this.discs.pop()
    // Undo may come while it still falls. Whoever waits for it has to go on.
    disc.landed?.()
    disc.lifted = true
    disc.speed = 9
    this.leaving.push(disc)
  },

  /** Opens the bottom: every disc falls out. */
  async empty() {
    this.settle()
    const old = this.discs
    this.discs = []
    if (!old.length) return
    for (const disc of old) {
      disc.landed?.()
      disc.speed = Math.random() * 3
      disc.spin = (Math.random() - 0.5) * 9
      disc.wait = Math.random() * 0.12
      this.leaving.push(disc)
    }
    sound.tone({ from: 300, to: 70, length: 0.4, volume: 0.1 })
    this.jolt.speed = 5
    await wait(calm ? 0 : 520)
  },

  /** Ends the ending: no rings, no fading, no hint. */
  settle() {
    this.over = null
    this.point(null)
    this.rings.forEach(mark => { mark.visible = false })
    for (const disc of this.discs) {
      disc.face('smirk')
      disc.dim = false
      disc.won = false
    }
  },

  /** Holds your disc above a column, or hides it with `null`. */
  hold(col, { waiting = false } = {}) {
    if (col !== null && this.handSize < 0.05) this.handX = col + 0.5
    this.held.col = col
    this.held.waiting = waiting
  },

  refuse() {
    this.held.refused = 0.35
    this.held.waiting = false
    sound.refuse()
  },

  /** Lights a column for a hint, or none with `null`. */
  point(col) {
    this.hinted = col
    if (col !== null) this.beam.position.x = col + 0.5
  },

  /** Shows the winning line. `line` has a bit for each cell: `7 * column + row`. */
  finish(winning, mood) {
    this.over = { since: this.clock, mood }
    let n = 0
    for (const disc of this.discs) {
      if (mood) disc.face(mood)
      disc.won = Boolean(winning >> BigInt(7 * disc.col + disc.row) & 1n)
      disc.dim = Boolean(winning) && !disc.won
      if (!disc.won) continue
      const mark = this.rings[n]
      if (mark) {
        mark.position.set(disc.col + 0.5, disc.row + 0.5, 0.32)
        mark.visible = true
        mark.scale.setScalar(0.001)
      }
      disc.turn = n
      n += 1
    }
  },

  celebrate() {
    this.stage.confetti([3.5, 7, 1], [12, 3], PARTY, 220)
  },

  // Every frame

  moveDisc(disc, seconds) {
    const goalX = disc.col + 0.5
    const goalY = disc.row + 0.5
    disc.x = approach(disc.x, goalX, 24, seconds)
    disc.z = approach(disc.z, 0, 16, seconds)
    if (disc.falling) {
      disc.speed -= GRAVITY * seconds
      disc.y += disc.speed * seconds
      if (disc.y <= goalY) {
        disc.y = goalY
        const hit = -disc.speed
        if (disc.landed) {
          sound.thud(0.4 + hit / 45)
          this.jolt.speed = -hit * 0.09
          if (hit > 14) this.stage.burst([goalX, goalY - 0.4, 0.5], ['#f3f6df', '#cfeeb4'], 6, 1.4)
          disc.landed()
          disc.landed = null
        }
        disc.speed = hit * BOUNCE
        disc.falling = disc.speed > 1.1
      }
    }
    disc.root.position.set(disc.x, disc.y, disc.z)
    const pulse = disc.won ? 0.35 + Math.sin(this.clock * 7 - disc.turn * 0.8) * 0.3 : 0
    disc.fade = approach(disc.fade ?? 1, disc.dim ? 0.38 : 1, 8, seconds)
    for (const look of disc.looks) {
      look.emissive.copy(look.color)
      look.emissiveIntensity = pulse
      look.userData.color ??= look.color.clone()
      look.color.copy(look.userData.color).multiplyScalar(disc.fade)
    }
  },

  moveLeaving(seconds) {
    this.leaving = this.leaving.filter(disc => {
      const { root } = disc
      if (disc.lifted) {
        root.position.y += disc.speed * seconds
        disc.size = approach(disc.size ?? 1, 0, 14, seconds)
        root.scale.setScalar(Math.max(0.001, disc.size))
      } else if ((disc.wait -= seconds) < 0) {
        disc.speed += GRAVITY * 0.8 * seconds
        root.position.y -= disc.speed * seconds
        // Once below the board there is room to tumble.
        if (root.position.y < -0.6) root.rotation.x += disc.spin * seconds
      }
      if (!calm && root.position.y > -9 && !(disc.size < 0.05)) return true
      root.removeFromParent()
      return false
    })
  },

  moveHand(seconds) {
    const { held, hand } = this
    const shown = held.col !== null
    const before = this.handX
    if (shown) this.handX = approach(this.handX, held.col + 0.5, 20, seconds)
    this.handSize = approach(this.handSize, shown ? 1 : 0, 20, seconds)
    held.refused = Math.max(0, held.refused - seconds)
    const no = Math.sin(held.refused * 50) * held.refused * 0.5
    const bob = calm ? 0 : Math.sin(this.clock * (held.waiting ? 6 : 3)) * (held.waiting ? 0.09 : 0.03)
    hand.visible = this.handSize > 0.03
    hand.scale.setScalar(Math.max(0.001, this.handSize))
    hand.position.set(this.handX + no, HELD + bob, 0.85)
    // It swings behind your hand like something with weight.
    const drag = (this.handX - before) / Math.max(seconds, 0.001)
    hand.rotation.z = approach(hand.rotation.z, Math.max(-0.6, Math.min(0.6, -drag * 0.06)), 14, seconds)
    hand.rotation.y = approach(hand.rotation.y, Math.max(-0.9, Math.min(0.9, drag * 0.09)), 14, seconds)

    const row = shown ? this.heightOf(held.col) : 6
    this.landing.visible = shown && row < 6 && !this.over
    this.landing.position.set((held.col ?? 0) + 0.5, row + 0.5, 0.02)
    this.landing.material.opacity = 0.55 + Math.sin(this.clock * 5) * 0.25
    this.shade.position.x = (held.col ?? 0) + 0.5
    this.shade.material.opacity = approach(this.shade.material.opacity, shown ? 0.1 : 0, 14, seconds)
  },

  draw(seconds) {
    this.clock += seconds
    for (const disc of this.discs) this.moveDisc(disc, seconds)
    this.moveLeaving(seconds)
    this.moveHand(seconds)
    this.beam.material.opacity = this.hinted === null ? 0 : 0.6 + Math.sin(this.clock * 6) * 0.25
    this.body.position.y = calm ? 0 : this.jolt.move(seconds) * 0.12
    if (this.over) {
      this.rings.forEach((mark, n) => {
        if (mark.visible) mark.scale.setScalar(Math.max(0.001, Stage.popUp((this.clock - this.over.since - 0.15 - n * 0.12) / 0.35)))
      })
    }
    this.aimCamera()
    this.stage.render(seconds)
  },

  /** The view tilts a little with your pointer, and wanders once the game is over. */
  lean: { x: 0, y: 0 },
  aimCamera() {
    const { rig } = this.stage
    const { over, lean, clock } = this
    rig.rate = over ? 2 : 5
    rig.yaw = over ? Math.sin(clock * 0.6) * 0.28 : lean.x * 0.12
    rig.pitch = over ? 0.05 : lean.y * 0.05
    rig.zoom = over ? 0.97 : 1
    if (calm) Object.assign(rig, { yaw: 0, pitch: 0, zoom: 1 })
  },
}

addEventListener('pointermove', event => {
  if (event.pointerType !== 'mouse') return
  board.lean = { x: event.clientX / innerWidth * 2 - 1, y: event.clientY / innerHeight * 2 - 1 }
})
