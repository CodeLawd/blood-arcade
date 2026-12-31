// Shows the heist in 3D. `game.js` changes the fields of `Scene`; `draw` moves everything there.
//
// The museum only moves when the thief does. `from` and `to` are the moments before and after the
// last step, and `glide` runs from 0 to 1 between them. What you see follows that a touch behind,
// which is what turns separate steps into one smooth run.

const WALL = .42 // wall height in tiles
const THIN = .42 // how thick the outer walls are
const LEAN = -.3 // everybody leans back a little, so you see faces and not hats
const RISE = .45 // seconds one piece of the building takes to pop up
const { approach, turn, calm } = Stage

const Scene = {
  stage: null,
  seconds: 0,
  size: 60, // pixels per tile, for taps

  place: null,
  theme: null,
  from: null, // { thief, look, cold }
  to: null,
  glide: 1,
  danger: { tiles: new Set(), steps: new Set() }, // tiles lit next beat; next steps that get you seen or caught
  mood: 'sneak',
  spotter: -1, // the watcher who just saw or caught you
  leaving: 0, // 0 to 1 as the thief steps out into the street
  alarm: 0, // 0 to 1 once the diamond is gone or guards are after you
  rival: null, // { from, to } tiles of a ghost running beside you
  trail: [], // tiles of a hint
  watchers: [], // everyone and everything that looks for you

  // --- Places ---

  start(canvas) {
    this.stage = Stage.create(canvas, { area: canvas.parentElement, lens: 20 })
    const { scene } = this.stage
    this.thief = Art.raccoon()
    this.ghost = Art.raccoon({ see: .5 })
    this.thiefAt = { x: 0, z: 0, yaw: 0, pace: 0, stride: 0 }
    this.ghostAt = { x: 0, z: 0, yaw: 0 }
    this.bounce = new Stage.Spring(1, 320, 13)
    scene.add(this.thief.root, this.ghost.root)
    this.plates = this.pool(40, () => part(scene, box(.88, .03, .88, .012), glow('#ff3d5e'), [0, .012, 0]))
    this.crosses = this.pool(5, () => {
      const cross = group(scene, 0, .05, 0)
      for (const side of [-1, 1]) part(cross, box(.5, .04, .1, .02), glow('#ffffff', { opacity: 1 }), [0, 0, 0], 1, [0, side * Math.PI / 4, 0])
      return cross
    })
    this.dots = this.pool(5, () => part(scene, ball, glow('#b8ffe3'), [0, .16, 0], .1))
  },

  pool(count, make) {
    return Array.from({ length: count }, () => {
      const thing = make()
      thing.visible = false
      return thing
    })
  },

  // Puts up a new museum. `entrance` lets it rise out of the ground.
  open(place, theme) {
    this.place = place
    this.theme = theme
    this.building?.removeFromParent()
    this.building = group(this.stage.scene)
    this.opened = this.seconds
    this.heading = 0
    this.rising = []
    this.things = {}
    this.plants = new Map()
    this.lasers = []
    const { width, height, marks } = place
    this.stage.frame([THIN + .05, 0, THIN - .1], [width - THIN - .05, WALL + .15, height + .1])

    this.buildGround()
    this.buildWalls()
    marks.forEach((mark, tile) => this.furnish(mark, tile))
    this.watchers = place.kinds.map((kind, i) => this.hire(kind, i))
    this.countdown?.remove()
    this.countdown = null
  },

  // Everything rises in a wave that starts at the way in.
  rise(thing, x, z) {
    const start = this.spot(this.place.marks.indexOf('S'))
    const delay = Math.hypot(x - start.x - .5, z - start.y - .5) * .07
    this.rising.push({ thing, delay })
  },

  buildGround() {
    const { width, height, marks } = this.place
    const floors = marks.flatMap((mark, tile) => mark === '#' ? [] : [tile])
    const slab = part(this.building, box(width - THIN * 2 + .5, .5, height - THIN * 2 + .5, .16), this.theme.front, [width / 2, -.36, height / 2])
    slab.castShadow = false
    const floor = new THREE.InstancedMesh(box(.97, .12, .97, .03), paint('#ffffff', { roughness: .5 }), floors.length)
    const place = new THREE.Matrix4()
    const color = new THREE.Color()
    floors.forEach((tile, i) => {
      const { x, y } = this.spot(tile)
      floor.setMatrixAt(i, place.makeTranslation(x + .5, -.06, y + .5))
      floor.setColorAt(i, color.set(this.theme.floor[(x + y) % 2]))
    })
    floor.receiveShadow = true
    this.building.add(floor)

    this.carpets = []
    marks.forEach((mark, tile) => {
      if (mark !== 'S' && mark !== 'X') return
      const { x, y } = this.spot(tile)
      const side = this.streetSide(tile)
      const step = group(this.building, x + .5, 0, y + .5)
      step.rotation.y = Math.atan2(STEP_X[side], STEP_Y[side])
      const look = new THREE.MeshStandardMaterial({ color: '#c23a5c', roughness: .9 })
      part(step, box(.66, .05, 1.1, .02), look, [0, .012, .06])
      const arrows = [0, 1, 2].map(i => {
        const arrow = group(step, 0, .05, -.3 + i * .32)
        for (const lean of [-1, 1]) {
          part(arrow, box(.24, .03, .08, .015), glow('#d9ffe9'), [lean * .075, 0, -.03], 1, [0, lean * .75, 0])
        }
        return arrow
      })
      this.carpets.push({ mark, look, arrows })
    })
  },

  buildWalls() {
    const { width, height, marks } = this.place
    const walls = marks.flatMap((mark, tile) => mark === '#' ? [tile] : [])
    const block = new THREE.InstancedMesh(keepShape('block', () => new THREE.BoxGeometry(1, 1, 1)), paint(this.theme.wall), walls.length)
    const trim = new THREE.InstancedMesh(block.geometry, paint(this.theme.trim), walls.length)
    for (const mesh of [block, trim]) {
      mesh.castShadow = mesh.receiveShadow = true
      mesh.frustumCulled = false
      this.building.add(mesh)
    }
    trim.castShadow = false
    const start = this.spot(marks.indexOf('S'))
    // The outer walls are thinner, which leaves more of the screen for the inside.
    const pieces = walls.map(tile => {
      const { x, y } = this.spot(tile)
      const [left, right] = [x === 0 ? 1 - THIN : 0, x === width - 1 ? THIN : 1]
      const [back, front] = [y === 0 ? 1 - THIN : 0, y === height - 1 ? THIN : 1]
      return {
        x: x + (left + right) / 2, z: y + (back + front) / 2, w: right - left, d: front - back,
        delay: Math.hypot(x - start.x, y - start.y) * .07,
      }
    })
    const place = new THREE.Matrix4()
    this.raiseWalls = age => {
      pieces.forEach(({ x, z, w, d, delay }, i) => {
        const tall = Math.max(.001, Stage.popUp((age - delay) / RISE)) * WALL
        block.setMatrixAt(i, place.makeScale(w, tall, d).setPosition(x, tall / 2 - .01, z))
        trim.setMatrixAt(i, place.makeScale(w, .06, d).setPosition(x, tall, z))
      })
      block.instanceMatrix.needsUpdate = trim.instanceMatrix.needsUpdate = true
    }

    for (const tile of walls) {
      const { x, y } = this.spot(tile)
      if (this.mark(x, y + 1) === '#' || (x * 3 + y) % 2 || y >= height - 1) continue
      const picture = Art.painting(tile)
      picture.position.set(x + .5, WALL * .52, y + 1.02)
      this.building.add(picture)
      this.rise(picture, x + .5, y + 1)
    }
  },

  furnish(mark, tile) {
    if ('#.SX'.includes(mark)) return
    const { x, y } = this.spot(tile)
    const spot = group(this.building, x + .5, 0, y + .5)
    const across = (left, right) => '#LZ'.includes(this.mark(left, y)) && '#LZ'.includes(this.mark(right, y))
    this.rise(spot, x + .5, y + .5)
    if (mark === 'P') this.plants.set(tile, Art.plant(spot))
    if (mark === 'K') this.things.key = Art.key(group(spot, 0, .4, 0))
    if (mark === 'F') this.things.pan = Art.pan(group(spot, 0, .36, 0))
    if (mark === 'B') this.things.button = { cap: Art.button(spot), tile }
    if (mark === 'D') {
      Art.pedestal(spot)
      this.things.gem = Art.diamond(this.theme.gem)
      this.things.gem.position.y = .72
      spot.add(this.things.gem)
      this.thief.loot.clear()
      this.thief.loot.add(Art.diamond(this.theme.gem))
    }
    if (mark === 'L' || mark === 'Z') {
      if (!across(x - 1, x + 1)) spot.rotation.y = Math.PI / 2
      if (mark === 'L') this.things.door = Art.door(spot)
      else this.lasers.push(Art.laser(spot))
    }
  },

  hire(kind, i) {
    const watcher = kind === CAMERA ? Art.camera() : Art.guard(i)
    const light = Art.pool(kind === CAMERA ? '#ff8fa3' : '#ffe58a')
    light.position.y = .035
    if (kind !== CAMERA) watcher.body.scale.setScalar(1.12)
    this.building.add(watcher.root, light)
    const { tile, facing } = Rules.look(game.level, Rules.start(game.level))[i]
    const { x, y } = this.spot(tile)
    this.rise(watcher.root, x + .5, y + .5)
    return { ...watcher, kind, light, reach: 0, x: x + .5, z: y + .5, yaw: yawOf(facing), stride: 0, lying: 0, dreams: null }
  },

  // --- Geometry ---

  // Tile position; whole numbers are tile corners.
  spot(tile) {
    return { x: tile % this.place.width, y: Math.floor(tile / this.place.width) }
  },

  // A point above the middle of a tile.
  above(tile, up = 0) {
    const { x, y } = this.spot(tile)
    return new THREE.Vector3(x + .5, up, y + .5)
  },

  // The middle of a tile in page pixels.
  pagePoint(tile) {
    const middle = this.stage.locate(this.above(tile))
    const next = this.above(tile)
    next.x += 1
    this.size = this.stage.locate(next).x - middle.x
    return middle
  },

  // Part way between two tiles.
  between(from, to) {
    const a = this.spot(from)
    const b = this.spot(to)
    return {
      x: a.x + (b.x - a.x) * this.glide + .5, z: a.y + (b.y - a.y) * this.glide + .5,
      dx: b.x - a.x, dz: b.y - a.y,
    }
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

  // Puts the thief straight where it belongs, with no run in between.
  settleThief() {
    const { x, y } = this.spot(this.to.thief[0])
    Object.assign(this.thiefAt, { x: x + .5, z: y + .5, yaw: 0, pace: 0 })
  },

  draw(seconds) {
    if (!this.place) return
    this.drawBuilding()
    this.drawThings(seconds)
    this.drawDanger()
    this.watchers.forEach((watcher, i) => this.drawWatcher(watcher, i, seconds))
    this.drawThief(seconds)
    this.drawGhost(seconds)
    this.aimCamera()
    this.stage.render(seconds)
  },

  drawBuilding() {
    const age = calm ? 9 : this.seconds - this.opened
    if (this.settled !== this.building) {
      this.raiseWalls(age)
      for (const { thing, delay } of this.rising) thing.scale.setScalar(Math.max(.001, Stage.popUp((age - delay - .15) / RISE)))
      if (age > 2.5) this.settled = this.building
    }
    const flash = this.alarm * (.5 + Math.sin(this.seconds * 6) * .5)
    this.stage.sky.color.set('#ffffff').lerp(RED, flash * .75)
    this.stage.sky.groundColor.set('#8d7fc4').lerp(RED, this.alarm * .4)
    this.stage.sun.intensity = 2.3 - this.alarm * .7

    const loot = read(this.to.thief).loot
    for (const { mark, look, arrows } of this.carpets) {
      const wanted = loot && this.isExit(mark)
      look.color.set(wanted ? '#2fae6b' : '#c23a5c')
      arrows.forEach((arrow, i) => {
        arrow.visible = wanted
        for (const half of arrow.children) half.material.opacity = Math.max(.1, Math.sin(this.seconds * 6 - i * 1.1))
      })
    }
  },

  drawThings(seconds) {
    const { things, seconds: time, to } = this
    const thief = read(to.thief)
    const float = Math.sin(time * 2.6) * .04
    if (things.gem) {
      things.gem.visible = !thief.loot
      things.gem.rotation.y = time * 1.1
      things.gem.position.y = .72 + float
    }
    if (things.key) {
      things.key.visible = !thief.key
      things.key.rotation.y = time * 2
      things.key.position.y = .42 + float
    }
    if (things.pan) {
      things.pan.visible = !thief.panGone && !thief.pan
      things.pan.rotation.y = time * 1.6
      things.pan.position.y = .4 + float
    }
    if (things.door) {
      things.door.position.y = approach(things.door.position.y, thief.key ? -.75 : 0, 7, seconds)
      things.door.visible = things.door.position.y > -.72
    }
    if (things.button) {
      const { cap, tile } = things.button
      cap.position.y = approach(cap.position.y, thief.outage ? .1 : .18, 18, seconds)
      cap.material.emissiveIntensity = thief.outage ? 0 : .35 + Math.sin(time * 4) * .2
      if (thief.outage && !this.countdown) this.countdown = this.stage.label('', 'count', () => this.above(tile, .5))
      if (!thief.outage && this.countdown) {
        this.countdown.remove()
        this.countdown = null
      }
      if (this.countdown) {
        this.countdown.words.textContent = thief.outage
        this.countdown.element.classList.toggle('late', thief.outage <= 3)
      }
    }
    for (const beams of this.lasers) {
      // A flicker warns that the power is coming back.
      const live = thief.outage === 0
      beams.visible = live || (thief.outage <= 3 && Math.sin(time * 22) > .3)
      beams.children.forEach((beam, i) => { if (i % 2) beam.material.opacity = .4 + Math.sin(time * 30 + i) * .12 })
    }
    const hiding = this.place.marks[thief.tile] === 'P' && this.glide > .6 && !this.leaving
    for (const [tile, { leaves, peek }] of this.plants) {
      const inside = hiding && tile === thief.tile
      peek.visible = inside && this.mood !== 'sad'
      leaves.rotation.z = Math.sin(time * 1.6 + tile) * .03 + (inside ? Math.sin(time * 26) * .02 : 0)
      const plump = approach(leaves.scale.x, inside ? 1.12 : 1, 12, seconds)
      leaves.scale.setScalar(plump)
    }
  },

  // Red tiles are lit on the next beat. A cross marks a step that would get you seen or caught.
  drawDanger() {
    const ready = this.glide >= .75
    const { tiles, steps } = ready ? this.danger : NOTHING
    const pulse = .5 + Math.sin(this.seconds * 5) * .14
    const show = (things, list, paint) => {
      const spots = [...list]
      things.forEach((thing, i) => {
        thing.visible = i < spots.length
        if (!thing.visible) return
        const { x, y } = this.spot(spots[i])
        thing.position.x = x + .5
        thing.position.z = y + .5
        paint(thing, i)
      })
    }
    show(this.plates, [...tiles].filter(tile => this.place.marks[tile] !== 'P'), plate => { plate.material.opacity = pulse })
    show(this.crosses, steps, cross => cross.scale.setScalar(1 + Math.sin(this.seconds * 7) * .06))
    show(this.dots, this.trail, (dot, i) => {
      dot.material.opacity = .65 + Math.sin(this.seconds * 6 - i) * .35
      dot.position.y = .16 + Math.max(0, Math.sin(this.seconds * 6 - i)) * .12
    })
  },

  drawWatcher(watcher, i, seconds) {
    const { from, to, glide, seconds: time } = this
    const now = to.look[i]
    const was = from.look[i]
    const fell = to.cold[i]
    const down = fell !== undefined && glide > .5
    const goal = this.between(was.tile, fell ?? now.tile)
    // Whoever grabs the thief stops beside it.
    if (i === this.spotter && this.mood === 'sad') goal.x += .5
    const walking = was.tile !== now.tile && !down && glide < 1
    const spotted = i === this.spotter
    const { alarm, crew } = read(to.thief)
    const chasing = alarm > 0 && crew[i] > 0
    watcher.x = approach(watcher.x, goal.x, 24, seconds)
    watcher.z = approach(watcher.z, goal.z, 24, seconds)
    const facing = spotted ? Math.atan2(this.thiefAt.x - watcher.x, this.thiefAt.z - watcher.z)
      : down || (!now.awake && watcher.kind !== CAMERA) ? 0 : yawOf(now.facing)
    watcher.yaw = turn(watcher.yaw, facing, 13, seconds)
    if (walking) watcher.stride += seconds * 3

    const { root } = watcher
    root.position.set(watcher.x, 0, watcher.z)
    root.rotation.y = watcher.yaw
    if (watcher.kind === CAMERA) {
      watcher.move({ time, awake: now.awake })
    } else {
      const asleep = down || !now.awake
      watcher.lying = approach(watcher.lying, asleep ? 1 : 0, 10, seconds)
      // Asleep or knocked out, a guard lies on its back with its head towards the wall.
      root.rotation.x = LEAN + watcher.lying * (-Math.PI / 2 - LEAN)
      root.position.y = watcher.lying * .16 + (spotted ? Math.abs(Math.sin(time * 9)) * .12 : 0)
      root.position.z += watcher.lying * .38
      watcher.move({ time, stride: watcher.stride, pace: walking ? 1 : 0, shocked: spotted || chasing })
      if (asleep && !watcher.dreams) {
        watcher.dreams = this.stage.label(down ? '💫' : 'z z z', down ? 'stars' : 'dreams',
          () => new THREE.Vector3(watcher.x, .5, watcher.z - .1))
      }
      if (!asleep && watcher.dreams) {
        watcher.dreams.remove()
        watcher.dreams = null
      }
    }

    // The light turns with whoever holds it, and stretches as walls come and go.
    const { light } = watcher
    watcher.reach = approach(watcher.reach, now.awake && !down ? now.reach + .45 : 0, 16, seconds)
    light.visible = watcher.reach > .06
    light.position.x = watcher.x
    light.position.z = watcher.z
    light.rotation.y = watcher.yaw
    light.scale.set(1, 1, Math.max(.01, watcher.reach))
  },

  drawThief(seconds) {
    const { thief, thiefAt: at, from, to, glide, place, leaving, mood, seconds: time } = this
    const now = read(to.thief)
    const goal = this.between(from.thief[0], now.tile)
    const moving = (goal.dx || goal.dz) && glide < 1
    const side = leaving ? this.streetSide(now.tile) : 0
    if (leaving) {
      goal.x += STEP_X[side] * leaving * .3
      goal.z += STEP_Y[side] * leaving * .3
    }
    at.x = approach(at.x, goal.x, 26, seconds)
    at.z = approach(at.z, goal.z, 26, seconds)
    at.pace = approach(at.pace, moving ? 1 : 0, moving ? 30 : 9, seconds)
    if (moving) at.stride += seconds * 3.4
    // It faces where it goes, and turns back to you when it stands still.
    if (goal.dx || goal.dz) this.heading = Math.atan2(goal.dx, goal.dz)
    const resting = !moving && at.pace < .05
    const facing = mood !== 'sneak' ? 0 : resting ? this.heading * .35 : this.heading
    at.yaw = turn(at.yaw, facing, resting ? 5 : 20, seconds)

    if (moving) this.wasMoving = true
    else if (this.wasMoving) {
      this.wasMoving = false
      this.bounce.speed = -3.2
    }
    const squash = calm ? 1 : this.bounce.move(seconds)
    const hop = moving && !calm ? Math.abs(Math.sin(glide * Math.PI)) * .1 : 0
    const cheer = mood === 'smug' && !calm ? Math.abs(Math.sin(time * 7)) * .2 : 0
    const hidden = place.marks[now.tile] === 'P' && glide > .6 && mood !== 'sad'
    this.hiding = approach(this.hiding ?? 0, hidden ? 1 : 0, 18, seconds)
    const shown = Math.max(.001, 1 - this.hiding)

    thief.root.visible = shown > .02
    thief.root.position.set(at.x, hop + cheer + this.hiding * .3, at.z)
    thief.root.rotation.set(LEAN, at.yaw, 0)
    thief.root.scale.set(shown / Math.sqrt(squash), shown * squash, shown / Math.sqrt(squash)).multiplyScalar(1.15)
    thief.loot.visible = now.loot
    thief.loot.rotation.y = time * 1.6
    // The winner holds it up high.
    const lift = mood === 'smug' ? .14 : 0
    thief.loot.position.y = 1.08 + lift + Math.sin(time * 3) * .02
    thief.loot.scale.setScalar(approach(thief.loot.scale.x, mood === 'smug' ? 1.5 : 1, 6, seconds))
    thief.pan.visible = now.pan
    thief.move({ time, pace: at.pace, stride: at.stride, mood })
    this.drawHunt(now, mood === 'sneak')
  },

  // Over a thief who slipped out of sight: how many steps are left to stay hidden.
  drawHunt({ alarm }, playing) {
    const counting = playing && alarm > 0 && alarm < ALARM
    if (counting && !this.hunt) {
      this.hunt = this.stage.label('', 'hunt', () => new THREE.Vector3(this.thiefAt.x, 1.45, this.thiefAt.z))
    }
    if (!counting && this.hunt) {
      this.hunt.remove()
      this.hunt = null
    }
    if (this.hunt) this.hunt.words.textContent = alarm
  },

  drawGhost(seconds) {
    const { ghost, ghostAt: at, rival } = this
    ghost.root.visible = !!rival
    if (!rival) return
    const goal = this.between(rival.from, rival.to)
    at.x = approach(at.x, goal.x, 20, seconds)
    at.z = approach(at.z, goal.z, 20, seconds)
    if (goal.dx || goal.dz) at.yaw = turn(at.yaw, Math.atan2(goal.dx, goal.dz), 14, seconds)
    ghost.root.position.set(at.x + .06, .06 + Math.sin(this.seconds * 4) * .04, at.z - .06)
    ghost.root.rotation.set(LEAN, at.yaw, 0)
    ghost.move({ time: this.seconds + 1, pace: this.glide < 1 ? 1 : 0, stride: this.seconds * 3 })
  },

  // The camera leans after the thief, moves in when it is caught, and swings round when it wins.
  aimCamera() {
    const { rig } = this.stage
    const { width, height } = this.place
    this.focus ??= new THREE.Vector3()
    this.focus.set(this.thiefAt.x, .4, this.thiefAt.z)
    rig.focus = this.focus
    const caught = this.mood === 'sad'
    const won = this.mood === 'smug'
    rig.rate = caught || won ? 3.2 : 4.5
    rig.pull = caught ? .85 : won ? .9 : 0
    rig.zoom = caught ? 1.75 : won ? 2 : 1
    rig.pitch = caught ? -.16 : won ? -.3 : (this.thiefAt.z / height - .5) * -.05
    rig.yaw = won ? Math.sin(this.seconds * .5) * .4 : (this.thiefAt.x / width - .5) * .13
    if (calm) Object.assign(rig, { zoom: 1, pull: 0, yaw: 0, pitch: 0 })
  },

  // --- Moments ---

  burst(tile, color = '#ffe27a') {
    this.stage.burst(this.above(tile, .5).toArray(), [color, '#ffffff', '#ffe27a'], 26, 2.6)
  },

  shout(tile, text, kind = 'alert', life = 1.2) {
    this.stage.label(text, `shout ${kind}`, () => this.above(tile, kind === 'alert' ? 1.75 : 1.2), life)
  },

  confetti() {
    const { width, height } = this.place
    this.stage.confetti([width / 2, 4, height / 2], [width + 2, height + 2], ['#ffd23f', '#7df3ff', '#ff5470', '#b8ffe3', '#ffffff', this.theme.gem])
  },

  // Takes away floating words and paper, for a fresh start.
  clearWords() {
    this.stage.clear()
    this.countdown = null
    this.hunt = null
    for (const watcher of this.watchers) watcher.dreams = null
  },
}

const RED = new THREE.Color('#ff4a6a')
const NOTHING = { tiles: [], steps: [] }
const yawOf = facing => Math.atan2(STEP_X[facing], STEP_Y[facing])
