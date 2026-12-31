// Draws the heist. `game.js` changes the fields of `Scene`; `draw` shows them.
//
// The museum only moves when the thief does. `from` and `to` are the moments before and after the
// last step, and `glide` runs from 0 to 1 between them.

const WALL_HEIGHT = .24
const TRIM = .3 // how much of the outer walls is left out

const Scene = {
  canvas: null,
  ctx: null,
  size: 60, // pixels per tile
  left: 0,
  top: 0,
  seconds: 0,

  place: null,
  theme: null,
  from: null, // { thief, look, cold }
  to: null,
  glide: 1,
  danger: { tiles: new Set(), steps: new Set() }, // tiles lit next beat; next steps that get you caught
  mood: 'sneak',
  spotter: -1, // the watcher who caught you
  leaving: 0, // 0 to 1 as the thief runs off down the street
  alarm: 0, // 0 to 1 once the diamond is gone
  rival: null, // { from, to } tiles of a ghost running beside you
  trail: [], // tiles of a hint
  effects: [],

  // --- Geometry ---

  resize() {
    const { place, canvas } = this
    const width = canvas.clientWidth
    const height = canvas.clientHeight
    const ratio = Math.min(devicePixelRatio || 1, 2)
    if (canvas.width !== Math.round(width * ratio) || canvas.height !== Math.round(height * ratio)) {
      canvas.width = Math.round(width * ratio)
      canvas.height = Math.round(height * ratio)
    }
    // Plans have walls all round. Trim the outer ones: they only take up room.
    this.size = Math.min(width / (place.width - TRIM * 2), height / (place.height - TRIM), 92)
    this.left = (width - place.width * this.size) / 2
    this.top = (height - (place.height + TRIM) * this.size) / 2
    const shake = this.shake > this.seconds ? Math.sin(this.seconds * 90) * .06 : 0
    const scale = ratio * this.size
    this.ctx.setTransform(scale, 0, 0, scale, ratio * this.left + shake * scale, ratio * this.top)
  },

  // Tile position in board units; whole numbers are tile corners.
  spot(tile) {
    return { x: tile % this.place.width, y: Math.floor(tile / this.place.width) }
  },

  // The middle of a tile in page pixels.
  pagePoint(tile) {
    const box = this.canvas.getBoundingClientRect()
    const { x, y } = this.spot(tile)
    return { x: box.left + this.left + (x + .5) * this.size, y: box.top + this.top + (y + .5) * this.size }
  },

  // Part way between two tiles.
  between(from, to) {
    const a = this.spot(from)
    const b = this.spot(to)
    const t = this.glide * this.glide * (3 - 2 * this.glide)
    return { x: a.x + (b.x - a.x) * t, y: a.y + (b.y - a.y) * t, dx: b.x - a.x, dy: b.y - a.y }
  },

  mark(x, y) {
    const { width, height, marks } = this.place
    return x < 0 || y < 0 || x >= width || y >= height ? '#' : marks[y * width + x]
  },

  // Which way out of the building a tile leads, or null for tiles that are not on the edge.
  streetSide(tile) {
    const { x, y } = this.spot(tile)
    if (y === this.place.height - 1) return 2
    if (y === 0) return 0
    if (x === 0) return 3
    return x === this.place.width - 1 ? 1 : null
  },

  isExit(mark) {
    return mark === 'X' || (mark === 'S' && !this.place.marks.includes('X'))
  },

  // --- Drawing ---

  // Runs `paint` with the origin at a point.
  at(x, y, paint) {
    this.ctx.save()
    this.ctx.translate(x, y)
    paint()
    this.ctx.restore()
  },

  draw() {
    if (!this.place) return
    const { ctx } = this
    this.resize()
    ctx.clearRect(-30, -30, 80, 80)
    ctx.save()
    this.drawFloor()
    this.drawLight()
    this.drawDanger()
    this.drawTrail()

    // Whatever stands lower on the plan is nearer, so it is drawn later.
    const standing = [...this.things(), ...this.watchers(), ...this.thieves()]
    standing.sort((a, b) => a.depth - b.depth)
    for (const thing of standing) thing.paint()
    ctx.restore()

    this.drawEffects()
  },

  drawFloor() {
    const { ctx, theme, seconds, alarm } = this
    const { width, height, marks } = this.place
    const outline = [TRIM, TRIM, width - TRIM * 2, height - TRIM, .25]
    ctx.shadowColor = '#000a'
    ctx.shadowBlur = this.size * .4
    Art.box(ctx, theme.wall, ...outline)
    ctx.shadowBlur = 0
    ctx.beginPath()
    ctx.roundRect(...outline)
    ctx.clip()

    const flash = alarm * (.5 + Math.sin(seconds * 6) * .5) * .3
    marks.forEach((mark, tile) => {
      if (mark === '#') return
      const { x, y } = this.spot(tile)
      const base = theme.floor[(x + y) % 2]
      Art.box(ctx, mix(base, '#b3203f', flash), x, y, 1.01, 1.01)
      if (mark === 'S' || mark === 'X') this.drawStreet(tile, mark)
    })
  },

  // A way in or out: red carpet through a gap in the wall. The way out glows once you have the loot.
  drawStreet(tile, mark) {
    const { ctx, seconds } = this
    const { x, y } = this.spot(tile)
    const side = this.streetSide(tile)
    const wanted = this.isExit(mark) && read(this.to.thief).loot
    this.at(x + .5, y + .5, () => {
      ctx.rotate(Math.atan2(STEP_Y[side], STEP_X[side]))
      Art.box(ctx, '#0f0b22', -.5, -.46, 1.14, .92)
      Art.box(ctx, wanted ? '#2fae6b' : '#a92c4e', -.5, -.32, 1.14, .64)
      if (wanted) {
        for (const i of [0, 1, 2]) {
          ctx.globalAlpha = Math.max(0, Math.sin(seconds * 6 - i * 1.1))
          Art.shape(ctx, null, () => {
            ctx.moveTo(-.4 + i * .3, -.17)
            ctx.lineTo(-.23 + i * .3, 0)
            ctx.lineTo(-.4 + i * .3, .17)
          }, .09, '#d9ffe9')
        }
      }
    })
  },

  // Light on the floor, turning and sliding with whoever holds it.
  drawLight() {
    const { ctx, from, to } = this
    to.look.forEach((now, i) => {
      if (!now.awake) return
      const was = from.look[i].awake ? from.look[i] : now
      const { x, y } = this.between(was.tile, now.tile)
      const quarter = ((now.facing - was.facing + 5) % 4) - 1 // -1, 0, 1 or 2 quarter turns
      const angle = (was.facing - 1 + quarter * this.glide) * Math.PI / 2
      const reach = was.reach + (now.reach - was.reach) * this.glide + .45
      const camera = this.place.kinds[i] === CAMERA
      this.at(x + .5, y + .5, () => {
        ctx.rotate(angle)
        const glow = ctx.createLinearGradient(0, 0, reach, 0)
        glow.addColorStop(0, camera ? '#ffc9d4ee' : '#fff3b8ee')
        glow.addColorStop(1, camera ? '#ff7d9366' : '#ffe27a77')
        Art.shape(ctx, glow, () => {
          ctx.moveTo(0, -.12)
          ctx.lineTo(reach, -.44)
          ctx.quadraticCurveTo(reach + .1, 0, reach, .44)
          ctx.lineTo(0, .12)
        })
      })
    })
  },

  // Red tiles are lit on the next beat. A cross marks a neighbour that would get you caught.
  drawDanger() {
    const { ctx, danger, seconds, place } = this
    if (this.glide < 1) return
    const pulse = .5 + Math.sin(seconds * 5) * .12
    for (const tile of danger.tiles) {
      const { x, y } = this.spot(tile)
      if (place.marks[tile] === 'P') continue
      ctx.globalAlpha = pulse
      Art.box(ctx, '#ff3d5e', x + .07, y + .07, .86, .86, .14)
      ctx.globalAlpha = 1
    }
    for (const tile of danger.steps) {
      const { x, y } = this.spot(tile)
      Art.shape(ctx, null, () => {
        ctx.moveTo(x + .32, y + .32)
        ctx.lineTo(x + .68, y + .68)
        ctx.moveTo(x + .68, y + .32)
        ctx.lineTo(x + .32, y + .68)
      }, .1, '#fff')
    }
  },

  drawTrail() {
    const { ctx, trail, seconds } = this
    trail.forEach((tile, i) => {
      const { x, y } = this.spot(tile)
      ctx.globalAlpha = .5 + Math.sin(seconds * 6 - i) * .35
      Art.oval(ctx, '#b8ffe3', x + .5, y + .5, .13)
      ctx.globalAlpha = 1
    })
  },

  // Walls and furniture.
  things() {
    const { ctx, theme, seconds, place, to } = this
    const { width, marks } = place
    const thief = read(to.thief)
    const list = []
    marks.forEach((mark, tile) => {
      const { x, y } = this.spot(tile)
      const add = (depth, paint) => list.push({ depth: y + depth, paint: () => this.at(x + .5, y + .74, paint) })
      if (mark === '#') list.push({ depth: y + .5, paint: () => this.drawWall(x, y, tile) })
      if (mark === 'P') add(.62, () => Art.plant(ctx, thief.tile === tile && this.glide > .6 && !this.leaving, seconds + tile))
      if (mark === 'K' && !thief.key) add(.3, () => Art.key(ctx, seconds))
      if (mark === 'F' && !thief.panGone) add(.3, () => Art.pan(ctx, seconds))
      if (mark === 'B') add(.2, () => this.drawButton(thief.outage))
      if (mark === 'D') {
        add(.5, () => {
          Art.pedestal(ctx)
          if (!thief.loot) Art.diamond(ctx, seconds, theme.gem)
        })
      }
      if (mark === 'L') {
        const across = this.mark(x - 1, y) === '#' && this.mark(x + 1, y) === '#'
        add(.45, () => {
          ctx.translate(0, -.24)
          Art.frame(ctx, across, !thief.key)
          if (!thief.key) Art.door(ctx)
        })
      }
      if (mark === 'Z') {
        const joined = column => '#Z'.includes(this.mark(column, y))
        const flat = joined(x - 1) && joined(x + 1)
        add(.4, () => {
          ctx.translate(0, -.3)
          Art.laser(ctx, flat, thief.outage === 0, thief.outage <= 3, seconds)
        })
      }
    })
    return list
  },

  drawWall(x, y, tile) {
    const { ctx, theme } = this
    const faces = this.mark(x, y + 1) !== '#'
    Art.box(ctx, theme.front, x, y, 1.01, 1)
    Art.box(ctx, theme.wall, x, y - WALL_HEIGHT, 1.01, faces ? .72 : 1.01)
    if (this.mark(x, y - 1) !== '#') Art.box(ctx, '#ffffff2e', x, y - WALL_HEIGHT, 1.01, .05)
    if (faces && (x * 3 + y) % 2 === 0 && y < this.place.height - 1) {
      this.at(x + .5, y + .74, () => Art.painting(ctx, tile))
    }
  },

  drawButton(left) {
    const { ctx } = this
    Art.button(ctx, left)
    if (!left) return
    ctx.font = '900 .5px ui-rounded, system-ui, sans-serif'
    ctx.textAlign = 'center'
    ctx.lineWidth = .14
    ctx.lineJoin = 'round'
    ctx.strokeStyle = INK
    ctx.strokeText(left, 0, -.36)
    ctx.fillStyle = left <= 3 ? '#ff5470' : '#fff'
    ctx.fillText(left, 0, -.36)
  },

  watchers() {
    const { ctx, seconds, from, to, place, glide } = this
    return to.look.map((now, i) => {
      const kind = place.kinds[i]
      const cold = to.cold[i] !== undefined && glide > .5
      const was = from.look[i]
      const spot = to.cold[i] !== undefined && glide >= 1
        ? this.spot(to.cold[i])
        : this.between(was.tile, to.cold[i] ?? now.tile)
      const facing = glide < .5 ? was.facing : now.facing
      const walking = was.tile !== now.tile && !cold
      return {
        depth: spot.y + (cold ? .45 : .58),
        paint: () => this.at(spot.x + .5, spot.y + .74, () => {
          if (kind === CAMERA) return Art.camera(ctx, { facing, time: now.awake ? seconds : 0 })
          if (cold || !now.awake) return Art.sleeper(ctx, { variant: i, time: seconds, bonked: cold })
          if (i === this.spotter) ctx.translate(0, -Math.abs(Math.sin(seconds * 9)) * .1)
          Art.guard(ctx, {
            facing: i === this.spotter ? 2 : facing, stride: walking ? glide : 0, variant: i,
            mood: i === this.spotter ? 'shocked' : 'calm',
          })
        }),
      }
    })
  },

  thieves() {
    const { ctx, seconds, from, to, glide, place, theme, leaving, mood } = this
    const list = []
    if (this.rival) {
      const { x, y, dx } = this.between(this.rival.from, this.rival.to)
      list.push({ depth: y + .55, paint: () => this.at(x + .56, y + .72, () => Art.ghost(ctx, { time: seconds, alpha: .75, flip: dx < 0 })) })
    }

    const thief = read(to.thief)
    const { x, y, dx, dy } = this.between(from.thief[0], thief.tile)
    if (dx) this.flip = dx < 0
    const hidden = place.marks[thief.tile] === 'P' && glide > .6
    if (hidden && mood !== 'sad') return list
    const side = leaving ? this.streetSide(thief.tile) : 0
    list.push({
      depth: y + .6,
      paint: () => this.at(x + .5 + STEP_X[side] * leaving * 1.3, y + .74 + STEP_Y[side] * leaving * 1.3, () => {
        ctx.globalAlpha = 1 - leaving
        Art.thief(ctx, {
          stride: dx || dy ? glide % 1 : leaving * 3 % 1, loot: thief.loot ? theme.gem : null, pan: thief.pan,
          flip: this.flip, mood, look: [.6, Math.sign(dy) * .6], time: seconds,
        })
      }),
    })
    return list
  },

  // --- Effects: short-lived drawings, each a function of how far through its life it is ---

  addEffect(life, paint) {
    this.effects.push({ start: this.seconds, life, paint })
  },

  drawEffects() {
    this.effects = this.effects.filter(effect => this.seconds < effect.start + effect.life)
    for (const { start, life, paint } of this.effects) {
      this.ctx.save()
      paint(this.ctx, (this.seconds - start) / life)
      this.ctx.restore()
    }
  },

  burst(tile, color = '#ffe27a') {
    const { x, y } = this.spot(tile)
    this.addEffect(.6, (ctx, age) => {
      ctx.globalAlpha = 1 - age
      ctx.translate(x + .5, y + .4)
      Art.shape(ctx, null, () => ctx.arc(0, 0, .2 + age * .8, 0, Math.PI * 2), .1 * (1 - age), '#fff')
      for (let i = 0; i < 8; i++) {
        const angle = i * Math.PI / 4 + tile
        Art.star(ctx, Math.cos(angle) * age, Math.sin(angle) * age, .18 * (1 - age), color)
      }
    })
  },

  shout(tile, text, color = '#ff3d5e', life = 1.2) {
    const { x, y } = this.spot(tile)
    this.addEffect(life, (ctx, age) => {
      const grow = Math.min(1, age * 8)
      ctx.globalAlpha = Math.min(1, (1 - age) * 4)
      ctx.font = '900 .62px ui-rounded, "SF Pro Rounded", system-ui, sans-serif'
      ctx.textAlign = 'center'
      // Keep the words on the board.
      const half = ctx.measureText(text).width / 2
      ctx.translate(Math.max(half + TRIM, Math.min(this.place.width - half - TRIM, x + .5)), Math.max(.9, y - .3))
      ctx.scale(grow, grow)
      ctx.lineWidth = .18
      ctx.lineJoin = 'round'
      ctx.strokeStyle = '#fff'
      ctx.strokeText(text, 0, 0)
      ctx.fillStyle = color
      ctx.fillText(text, 0, 0)
    })
  },

  confetti() {
    const { width, height } = this.place
    const colors = ['#ffd23f', '#7df3ff', '#ff5470', '#b8ffe3', '#fff']
    for (let i = 0; i < 90; i++) {
      const x = Math.random() * width
      const drift = Math.random() * 2 - 1
      const life = 2 + Math.random() * 1.6
      this.addEffect(life, (ctx, age) => {
        ctx.globalAlpha = Math.min(1, (1 - age) * 3)
        ctx.translate(x + drift * age, -.6 + age * age * (height + 1))
        ctx.rotate(age * 9 * drift)
        Art.box(ctx, colors[i % colors.length], -.07, -.04, .14, .08)
      })
    }
  },
}

// Blends two '#rrggbb' colours; `amount` 0 gives the first.
function mix(first, second, amount) {
  const parts = color => [1, 3, 5].map(i => parseInt(color.slice(i, i + 2), 16))
  const [a, b] = [parts(first), parts(second)]
  return `rgb(${a.map((value, i) => Math.round(value + (b[i] - value) * amount)).join(' ')})`
}
