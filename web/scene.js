// Draws the museum. `game.js` changes the fields of `Scene`; `draw` shows them.
//
// Time is counted in beats. Between beat n and n + 1 everyone glides from their place on n to their
// place on n + 1 during the first part, then holds still, so each step can be read.

const GLIDE = .62
const WALL_HEIGHT = .24
const BORDER = .42

const Scene = {
  canvas: null,
  ctx: null,
  size: 60, // pixels per tile
  left: 0,
  top: 0,

  museum: null,
  pieces: [],
  staff: [], // Rules.watch for the pieces: staff[piece][beat]
  time: 0,
  seconds: 0,
  dark: 0, // 0 dusk, 1 night
  dawn: 0,

  night: null, // Rules.night while the ghosts run
  heist: null, // { route } while the real thief runs
  trail: null, // the last escape, left on the floor
  hole: null, // the tile on the trail where the staff were looking elsewhere
  lurker: null, // { tile, mood } for the thief waiting outside
  stolen: false,
  party: false,

  drag: null, // { kind, tile, ok }
  hint: null,
  cursor: null,
  effects: [],

  // --- Geometry ---

  resize() {
    const { museum, canvas } = this
    const width = canvas.clientWidth
    const height = canvas.clientHeight
    const ratio = Math.min(devicePixelRatio || 1, 2)
    if (canvas.width !== Math.round(width * ratio) || canvas.height !== Math.round(height * ratio)) {
      canvas.width = Math.round(width * ratio)
      canvas.height = Math.round(height * ratio)
    }
    const across = museum.width + BORDER * 2
    const down = museum.height + BORDER * 2 + WALL_HEIGHT
    this.size = Math.min(width / across, height / down, 104)
    this.left = (width - museum.width * this.size) / 2
    this.top = (height - museum.height * this.size + WALL_HEIGHT * this.size) / 2
    this.ctx.setTransform(ratio * this.size, 0, 0, ratio * this.size, ratio * this.left, ratio * this.top)
  },

  // Tile position in board units; whole numbers are tile corners.
  spot(tile) {
    return { x: tile % this.museum.width, y: Math.floor(tile / this.museum.width) }
  },

  // The tile under a point in page pixels, or null.
  tileAt(pageX, pageY) {
    const box = this.canvas.getBoundingClientRect()
    const x = Math.floor((pageX - box.left - this.left) / this.size)
    const y = Math.floor((pageY - box.top - this.top) / this.size)
    const inside = x >= 0 && y >= 0 && x < this.museum.width && y < this.museum.height
    return inside ? y * this.museum.width + x : null
  },

  // The middle of a tile in page pixels.
  pagePoint(tile) {
    const box = this.canvas.getBoundingClientRect()
    const { x, y } = this.spot(tile)
    return { x: box.left + this.left + (x + .5) * this.size, y: box.top + this.top + (y + .5) * this.size }
  },

  // Which way out an entrance leads.
  streetSide(tile) {
    const { x, y } = this.spot(tile)
    if (y === this.museum.height - 1) return 2
    if (y === 0) return 0
    return x === 0 ? 3 : 1
  },

  // --- Who is where ---

  // The beat being left, the beat being reached, and how far the glide between them is.
  moment(time = this.time) {
    const beat = Math.floor(time)
    const part = Math.min(1, (time - beat) / GLIDE)
    return { beat, glide: part * part * (3 - 2 * part) }
  },

  // A piece part way between two beats.
  pose(index) {
    const { beat, glide } = this.moment()
    const loop = this.staff[index]
    const from = loop[((beat % BEATS) + BEATS) % BEATS]
    const to = loop[(((beat + 1) % BEATS) + BEATS) % BEATS]
    const a = this.spot(from.tile)
    const b = this.spot(to.tile)
    const now = glide < .5 ? from : to
    const turn = from.facing === to.facing ? 0 : Math.PI * glide
    return {
      x: a.x + (b.x - a.x) * glide,
      y: a.y + (b.y - a.y) * glide,
      facing: now.facing,
      lit: now.lit,
      angle: (from.facing - 1) * Math.PI / 2 + turn,
      stride: from.tile === to.tile ? 0 : glide,
    }
  },

  // The piece whose drawing or home tile is under a page point.
  pieceAt(pageX, pageY) {
    const tile = this.tileAt(pageX, pageY)
    const box = this.canvas.getBoundingClientRect()
    const x = (pageX - box.left - this.left) / this.size - .5
    const y = (pageY - box.top - this.top) / this.size - .5
    const near = this.pieces.findIndex((_, i) => {
      const pose = this.pose(i)
      return Math.abs(pose.x - x) < .55 && y - pose.y < .55 && pose.y - y < .8
    })
    return near >= 0 ? near : this.pieces.findIndex(piece => piece.tile === tile)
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
    if (!this.museum) return
    const { ctx } = this
    this.resize()
    ctx.clearRect(-20, -20, 60, 60)
    this.drawBuilding()
    this.drawLight()
    this.drawFloorMarks()

    // Whatever stands lower on the plan is nearer, so it is drawn later.
    const standing = [...this.walls(), ...this.furniture(), ...this.people()]
    standing.sort((a, b) => a.depth - b.depth)
    for (const thing of standing) thing.paint()

    this.drawEffects()
  },

  drawBuilding() {
    const { ctx, museum, dark, dawn } = this
    const { width, height } = museum
    const outer = mix(mix('#2f8f8b', '#1b4f63', dark), '#3fb3a6', dawn)
    ctx.shadowColor = '#0008'
    ctx.shadowBlur = this.size * .5
    Art.box(ctx, outer, -BORDER, -BORDER - WALL_HEIGHT, width + BORDER * 2, height + BORDER * 2 + WALL_HEIGHT, .3)
    ctx.shadowBlur = 0
    Art.box(ctx, mix(mix('#1d5f66', '#12384a', dark), '#2b8d88', dawn), 0, -WALL_HEIGHT, width, WALL_HEIGHT)

    for (let tile = 0; tile < width * height; tile++) {
      const { x, y } = this.spot(tile)
      const plain = (x + y) % 2 ? '#5a4f96' : '#51468b'
      const night = (x + y) % 2 ? '#30285f' : '#2a2256'
      Art.box(ctx, mix(mix(plain, night, dark), (x + y) % 2 ? '#f3bd8f' : '#eab183', dawn), x, y, 1.01, 1.01)
    }

    for (const tile of museum.entrances) {
      const { x, y } = this.spot(tile)
      const side = this.streetSide(tile)
      const [dx, dy] = [STEP_X[side], STEP_Y[side]]
      const reach = side === 0 ? BORDER + WALL_HEIGHT : BORDER
      this.at(x + .5, y + .5, () => {
        const length = .42 + .5 + reach
        ctx.rotate(Math.atan2(dy, dx))
        Art.box(ctx, '#0f0b22', .5, -.42, reach + .02, .84)
        Art.box(ctx, mix('#d63d63', '#8f2447', dark * .6), -.42, -.32, length, .64, .06)
        Art.box(ctx, null, -.35, -.25, length, .5, .04, .03)
        for (const post of [-.5, .38]) Art.box(ctx, '#ffd23f', .5, post, .14, .12, .03, .025)
      })
    }
  },

  drawLight() {
    const { ctx } = this
    // Every tile that is ever lit, faintly. What stays dark is never watched.
    if (!this.night && !this.heist && !this.party) {
      const ever = new Set(this.staff.flat().flatMap(post => post.lit))
      for (const tile of ever) {
        const { x, y } = this.spot(tile)
        Art.box(ctx, '#ffd23f33', x + .04, y + .04, .92, .92, .1)
      }
    }
    if (this.party) return

    this.pieces.forEach((piece, i) => {
      if (piece.kind === DOOR) return
      const pose = this.pose(i)
      for (const tile of pose.lit) {
        const { x, y } = this.spot(tile)
        Art.box(ctx, '#ffd23f99', x + .02, y + .02, .96, .96, .1)
      }
      this.at(pose.x + .5, pose.y + .5, () => {
        const reach = pose.lit.length - .5
        ctx.rotate(pose.angle)
        const glow = ctx.createLinearGradient(0, 0, reach, 0)
        glow.addColorStop(0, '#fff3b8dd')
        glow.addColorStop(1, '#ffe27a55')
        Art.shape(ctx, glow, () => {
          ctx.moveTo(0, -.1)
          ctx.lineTo(reach, -.42)
          ctx.quadraticCurveTo(reach + .1, 0, reach, .42)
          ctx.lineTo(0, .1)
        })
      })
    })
  },

  drawFloorMarks() {
    const { ctx, museum, seconds } = this

    // Each guard's beat, as a dotted line between its two ends.
    if (!this.night && !this.party) {
      this.pieces.forEach((piece, i) => {
        if (piece.kind !== GUARD) return
        const start = this.spot(this.staff[i][0].tile)
        const end = this.spot(this.staff[i][2].tile)
        ctx.save()
        ctx.setLineDash([.02, .16])
        Art.shape(ctx, null, () => {
          ctx.moveTo(start.x + .5, start.y + .72)
          ctx.lineTo(end.x + .5, end.y + .72)
        }, .08, '#ffffffcc')
        ctx.restore()
      })
    }

    if (this.trail) this.drawTrail()

    for (const tile of museum.frames) {
      const { x, y } = this.spot(tile)
      const locked = this.pieces.some(piece => piece.kind === DOOR && piece.tile === tile)
      this.at(x + .5, y + .5, () => Art.frame(ctx, this.wallBeside(x, y), locked))
    }

    if (this.drag && this.drag.tile !== null) {
      const { x, y } = this.spot(this.drag.tile)
      Art.box(ctx, this.drag.ok ? '#7df3ff55' : '#ff547055', x + .04, y + .04, .92, .92, .12)
      Art.shape(ctx, null, () => ctx.roundRect(x + .04, y + .04, .92, .92, .12), .05, this.drag.ok ? '#7df3ff' : '#ff5470')
    }
    if (this.cursor !== null) {
      const { x, y } = this.spot(this.cursor)
      Art.shape(ctx, null, () => ctx.roundRect(x + .04, y + .04, .92, .92, .12), .06, '#7df3ff')
    }
    if (this.hint) {
      const { x, y } = this.spot(this.hint.tile)
      this.at(x + .5, y + .78, () => {
        Art.shape(ctx, null, () => ctx.arc(0, -.28, .44 + Math.sin(seconds * 5) * .04, 0, Math.PI * 2), .06, '#ffd23f')
        ctx.globalAlpha = .75
        Art.piece(ctx, this.hint.kind, { facing: this.hint.facing, time: seconds })
      })
    }
  },

  // Footprints of the last escape, and a ring where it slipped past the staff.
  drawTrail() {
    const { ctx, trail, seconds } = this
    const walked = this.heist ? Math.min(trail.length - 1, this.time) : trail.length - 1
    for (let i = 1; i <= walked; i++) {
      const a = this.spot(trail[i - 1].tile)
      const b = this.spot(trail[i].tile)
      if (a.x === b.x && a.y === b.y) continue
      const angle = Math.atan2(b.y - a.y, b.x - a.x)
      const color = trail[i].loot ? '#7df3ff' : '#ff9ec0'
      for (const [along, side] of [[.25, -.09], [.75, .09]]) {
        this.at(a.x + .5 + (b.x - a.x) * along, a.y + .62 + (b.y - a.y) * along, () => {
          ctx.rotate(angle)
          // Always to the right of the way it walks, so there and back stay apart.
          Art.oval(ctx, color, 0, side * .7 + .2, .08, .05)
        })
      }
    }
    if (this.hole !== null && !this.heist) {
      const { x, y } = this.spot(this.hole)
      const pulse = .4 + Math.sin(seconds * 4) * .05
      Art.shape(ctx, null, () => ctx.ellipse(x + .5, y + .55, pulse, pulse * .8, 0, 0, Math.PI * 2), .07, '#ff5470')
    }
  },

  // Whether a passage runs up and down here, so its frame has a post on each side.
  wallBeside(x, y) {
    const { width, open } = this.museum
    const solid = column => column < 0 || column >= width || !open.has(y * width + column)
    return solid(x - 1) && solid(x + 1)
  },

  walls() {
    const { ctx, museum, dark, dawn } = this
    const { width, height, open } = museum
    const top = mix(mix('#3aa39b', '#22607a', dark), '#62d0c0', dawn)
    const front = mix(mix('#1d6a70', '#143f55', dark), '#2b8d88', dawn)
    const list = []
    for (let tile = 0; tile < width * height; tile++) {
      if (open.has(tile)) continue
      const { x, y } = this.spot(tile)
      const faces = y + 1 < height && open.has(tile + width)
      list.push({
        depth: y + .5,
        paint: () => {
          Art.box(ctx, front, x, y, 1.01, 1)
          Art.box(ctx, top, x, y - WALL_HEIGHT, 1.01, faces ? .72 : 1.01)
          if (y === 0 || open.has(tile - width)) Art.box(ctx, '#ffffff2e', x, y - WALL_HEIGHT, 1.01, .05)
          if (faces && (x * 3 + y) % 2 === 0) this.at(x + .5, y + .74, () => Art.painting(ctx, x + y * 2))
        },
      })
    }
    return list
  },

  furniture() {
    const { ctx, museum, seconds } = this
    const { x, y } = this.spot(museum.diamond)
    const carried = this.heist && this.heist.route[Math.max(0, Math.min(this.heist.route.length - 1, Math.floor(this.time + 1 - GLIDE)))].loot
    const list = [{
      depth: y + .5,
      paint: () => this.at(x + .5, y + .68, () => {
        Art.pedestal(ctx)
        if (!this.stolen && !carried) Art.diamond(ctx, seconds)
      }),
    }]
    return list
  },

  people() {
    const { ctx, seconds } = this
    const list = []
    const add = (x, y, paint) => list.push({ depth: y + .6, paint: () => this.at(x + .5, y + .74, paint) })

    this.pieces.forEach((piece, i) => {
      if (this.drag && this.drag.index === i) return
      const pose = this.pose(i)
      const hop = this.party && piece.kind === GUARD ? Math.abs(Math.sin(seconds * 7 + i)) * .16 : 0
      const mood = this.party ? 'happy' : this.stolen ? 'shocked' : 'calm'
      add(pose.x, pose.y, () => {
        ctx.translate(0, piece.kind === DOOR ? -.24 : -hop)
        Art.piece(ctx, piece.kind, {
          facing: this.party ? 2 : pose.facing, stride: pose.stride, variant: piece.variant ?? i, mood, time: seconds,
        })
      })
    })

    if (this.lurker) {
      const { x, y } = this.spot(this.lurker.tile)
      const flip = this.spot(this.museum.diamond).x < x
      add(x, y, () => Art.thief(ctx, { mood: this.lurker.mood, flip, loot: this.lurker.loot, look: [.5, -.6], time: seconds }))
    }
    if (this.heist) this.addThief(add)
    if (this.night) this.addGhosts(add)
    return list
  },

  addThief(add) {
    const { ctx, seconds, heist: { route } } = this
    const last = route.length - 1
    const { beat, glide } = this.moment()
    const from = this.spot(route[Math.max(0, Math.min(last, beat))].tile)
    const to = this.spot(route[Math.max(0, Math.min(last, beat + 1))].tile)
    let x = from.x + (to.x - from.x) * glide
    let y = from.y + (to.y - from.y) * glide
    // Past the end of the route, run off down the street.
    if (this.time > last) {
      const side = this.streetSide(route[last].tile)
      const out = Math.min(1.4, (this.time - last) * .9)
      ctx.globalAlpha = 1
      x += STEP_X[side] * out
      y += STEP_Y[side] * out
    }
    const loot = route[Math.max(0, Math.min(last, beat + (glide > .9 ? 1 : 0)))].loot
    const moving = from.x !== to.x || from.y !== to.y
    const fade = Math.max(0, 1 - Math.max(0, this.time - last))
    add(x, y, () => {
      ctx.globalAlpha = fade
      Art.thief(ctx, {
        stride: moving ? glide : 0, loot, flip: to.x < from.x, time: seconds,
        look: [.6, Math.sign(to.y - from.y) * .7], mood: loot && !moving ? 'smug' : 'sneak',
      })
    })
  },

  // Shows the search itself. A thief can be at a reached situation on the first beat the search
  // found it, and again every six beats after, by starting later.
  addGhosts(add) {
    const { ctx, seconds, night } = this
    const { beat, glide } = this.moment()
    const next = beat + 1
    const show = (move, alpha) => {
      const a = this.spot(move.from)
      const b = this.spot(move.tile)
      const x = a.x + (b.x - a.x) * glide + (move.loot ? .1 : -.06)
      const y = a.y + (b.y - a.y) * glide + (move.loot ? .04 : 0)
      add(x, y, () => Art.ghost(ctx, { loot: move.loot, time: seconds + move.tile, alpha, flip: b.x < a.x }))
    }
    for (const move of night.reached) {
      if (move.beat <= next && (next - move.beat) % BEATS === 0) show(move, .72)
    }
    if (glide < 1) for (const move of night.caught) if (move.beat === next) show(move, .72)
  },

  // --- Effects: short-lived drawings, each a function of how far through its life it is ---

  addEffect(life, paint) {
    this.effects.push({ start: this.seconds, life, paint })
  },

  drawEffects() {
    this.effects = this.effects.filter(effect => this.seconds < effect.start + effect.life)
    for (const { start, life, paint } of this.effects) {
      this.ctx.save()
      if (this.seconds >= start) paint(this.ctx, (this.seconds - start) / life)
      this.ctx.restore()
    }
  },

  // A caught ghost bursts.
  pop(tile) {
    const { x, y } = this.spot(tile)
    this.addEffect(.4, (ctx, age) => {
      ctx.globalAlpha = 1 - age
      ctx.translate(x + .5, y + .4)
      Art.shape(ctx, null, () => ctx.arc(0, 0, .15 + age * .4, 0, Math.PI * 2), .09 * (1 - age), '#fff')
      for (let i = 0; i < 5; i++) {
        const angle = i * 1.26 + tile
        Art.star(ctx, Math.cos(angle) * age * .55, Math.sin(angle) * age * .55, .13 * (1 - age), '#ffe27a')
      }
    })
  },

  ring(tile, color = '#7df3ff') {
    const { x, y } = this.spot(tile)
    this.addEffect(.5, (ctx, age) => {
      ctx.globalAlpha = 1 - age
      Art.shape(ctx, null, () => ctx.arc(x + .5, y + .5, .3 + age * .6, 0, Math.PI * 2), .08, color)
    })
  },

  shout(tile, text, life = 1.1, color = '#ff5470') {
    const { x, y } = this.spot(tile)
    this.addEffect(life, (ctx, age) => {
      const grow = Math.min(1, age * 8)
      ctx.globalAlpha = Math.min(1, (1 - age) * 4)
      ctx.font = '900 .5px ui-rounded, "SF Pro Rounded", system-ui, sans-serif'
      ctx.textAlign = 'center'
      // Keep the words on the board.
      const half = ctx.measureText(text).width / 2
      const middle = Math.max(half - .2, Math.min(this.museum.width - half + .2, x + .5))
      ctx.translate(middle, Math.max(.2, y - .35))
      ctx.scale(grow, grow)
      ctx.lineWidth = .16
      ctx.lineJoin = 'round'
      ctx.strokeStyle = '#fff'
      ctx.strokeText(text, 0, 0)
      ctx.fillStyle = color
      ctx.fillText(text, 0, 0)
    })
  },

  confetti() {
    const { width, height } = this.museum
    const colors = ['#ffd23f', '#7df3ff', '#ff5470', '#b8ffe3', '#fff']
    for (let i = 0; i < 90; i++) {
      const x = Math.random() * width
      const drift = Math.random() * 2 - 1
      const delay = Math.random() * 1.2
      this.addEffect(2.6 + delay, (ctx, age) => {
        const fall = Math.max(0, age * (2.6 + delay) - delay) / 2.6
        if (!fall) return
        ctx.globalAlpha = Math.min(1, (1 - fall) * 3)
        ctx.translate(x + drift * fall, -.6 + fall * fall * (height + 1))
        ctx.rotate(fall * 9 * drift)
        Art.box(ctx, colors[i % colors.length], -.07, -.04, .14, .08)
      })
    }
  },
}

// Blends two '#rrggbb' colours or a blend of them; `amount` 0 gives the first.
function mix(first, second, amount) {
  const parts = color => color.startsWith('#')
    ? [1, 3, 5].map(i => parseInt(color.slice(i, i + 2), 16))
    : color.match(/\d+/g).map(Number)
  const [a, b] = [parts(first), parts(second)]
  return `rgb(${a.map((value, i) => Math.round(value + (b[i] - value) * amount)).join(' ')})`
}
