// The stage in 3D. It holds the frames of one loop, moves smoothly between them, and shows the room.
// Time is measured in ticks: 2.5 is halfway between frame 2 and frame 3.

const AIM = { '^': [0, -1], v: [0, 1], '<': [-1, 0], '>': [1, 0] }
const WALL = 0.32 // wall height in tiles
const THIN = 0.42 // how thick the outer walls are
const LEAN = -0.3 // everybody leans back a little, so you see faces and not hats
const RISE = 0.45 // seconds one piece of the room takes to pop up
const PARTY = ['#ffc928', '#e63946', '#2f7df6', '#17b8a6', '#fffaf0', '#f472b6']
const { calm, approach, turn } = Stage

function createScene(canvas) {
  const stage = Stage.create(canvas, { area: canvas.parentElement, lens: 20, pitch: 56, tallPitch: 66 })
  let room = null
  let building = null
  let frames = []
  let tapes = []
  let time = 0 // in ticks
  let clock = 0 // in seconds
  let motion = null
  let opened = 0
  let lastDraw = 0
  let mood = 'play' // play, party after a win, or film while a finished heist plays back
  let raiseWalls = null
  let rising = []
  let doors = []
  let buttons = []
  let chutes = []
  let exit = null
  let laser = null
  let bubbles = []
  let you = null

  // The crew is built once and used in every room.
  const crew = SELF_COLOURS.map((colour) => {
    const self = makeSelf(colour)
    self.root.visible = false
    stage.scene.add(self.root)
    return { ...self, x: 0, z: 0, yaw: 0, pace: 0, stride: 0, aside: 0, born: 0, squash: new Stage.Spring(1, 320, 13), walked: false }
  })
  const duck = makeDuck()
  const duckAt = { x: 0, y: 0, z: 0 }
  const beam = makeBeam()
  const spark = part(stage.scene, ball, glow('#fff0c8', { opacity: 0.9 }), [0, 0, 0], 0.14)
  const halo = part(stage.scene, ring(0.33, 0.028), glow('#ffffff', { opacity: 0.8 }), [0, 0.03, 0], 1, [Math.PI / 2, 0, 0])
  const goal = makeArrow('#1f1730')
  goal.rotation.x = -1 // Turned towards the camera, or it would be seen from above as a dot.
  goal.scale.setScalar(1.35)
  const advice = makeArrow('#1f9d61')
  stage.scene.add(duck, beam, goal, advice)

  // What the game wants pointed out: a cell for the arrow, and a key for the hint.
  const pointer = { cell: null, hintKey: null }

  const isWall = (cell) => '#^v<>'.includes(room.tiles[cell])
  const place = (cell) => [cell % room.width, Math.floor(cell / room.width)]
  const middle = (cell, up = 0) => {
    const [x, y] = place(cell)
    return new THREE.Vector3(x + 0.5, up, y + 0.5)
  }
  const currentSelf = () => tapes.length - 1
  const frameNow = () => frames[Math.min(Math.round(time), frames.length - 1)]

  // --- Building a room ---

  function build() {
    building?.removeFromParent()
    building = group(stage.scene)
    ;[rising, doors, buttons, chutes, exit, laser] = [[], [], [], [], null, null]
    opened = clock
    const { width, height, tiles } = room
    stage.frame([THIN, 0, THIN - 0.1], [width - THIN, WALL + 0.35, height - THIN + 0.1])

    const slab = part(building, box(width - THIN * 2 + 0.5, 0.5, height - THIN * 2 + 0.5, 0.16), '#3d2d60', [width / 2, -0.36, height / 2])
    slab.castShadow = false
    buildFloor()
    buildWalls()
    tiles.forEach(furnish)
  }

  // Everything rises in a wave that starts where you walk in.
  function rise(thing, cell) {
    const [x, y] = place(cell)
    const [startX, startY] = place(room.start)
    rising.push({ thing, delay: Math.hypot(x - startX, y - startY) * 0.07 + 0.15 })
  }

  function buildFloor() {
    const cells = room.tiles.flatMap((_, cell) => (isWall(cell) ? [] : [cell]))
    const floor = new THREE.InstancedMesh(box(0.97, 0.12, 0.97, 0.03), paint('#ffffff', { roughness: 0.6 }), cells.length)
    const spot = new THREE.Matrix4()
    const tint = new THREE.Color()
    cells.forEach((cell, i) => {
      const [x, y] = place(cell)
      floor.setMatrixAt(i, spot.makeTranslation(x + 0.5, -0.06, y + 0.5))
      floor.setColorAt(i, tint.set((x + y) % 2 ? '#e3c48c' : '#f2d9a6'))
    })
    floor.receiveShadow = true
    building.add(floor)
  }

  function buildWalls() {
    const walls = room.tiles.flatMap((_, cell) => (isWall(cell) ? [cell] : []))
    const block = new THREE.InstancedMesh(new THREE.BoxGeometry(1, 1, 1), paint('#6b50a6'), walls.length)
    const trim = new THREE.InstancedMesh(block.geometry, paint('#8468c4'), walls.length)
    block.castShadow = true
    for (const mesh of [block, trim]) {
      mesh.receiveShadow = true
      mesh.frustumCulled = false
      building.add(mesh)
    }
    const [startX, startY] = place(room.start)
    // The outer walls are thinner, which leaves more space for the room.
    const pieces = walls.map((cell) => {
      const [x, y] = place(cell)
      const [left, right] = [x === 0 ? 1 - THIN : 0, x === room.width - 1 ? THIN : 1]
      const [back, front] = [y === 0 ? 1 - THIN : 0, y === room.height - 1 ? THIN : 1]
      return { x: x + (left + right) / 2, z: y + (back + front) / 2, w: right - left, d: front - back, delay: Math.hypot(x - startX, y - startY) * 0.07 }
    })
    const spot = new THREE.Matrix4()
    raiseWalls = (age) => {
      pieces.forEach(({ x, z, w, d, delay }, i) => {
        const tall = Math.max(0.001, Stage.popUp((age - delay) / RISE)) * WALL
        block.setMatrixAt(i, spot.makeScale(w, tall, d).setPosition(x, tall / 2 - 0.01, z))
        trim.setMatrixAt(i, spot.makeScale(w, 0.06, d).setPosition(x, tall, z))
      })
      block.instanceMatrix.needsUpdate = trim.instanceMatrix.needsUpdate = true
    }
    for (const cell of walls) {
      const [x, y] = place(cell)
      const below = cell + room.width
      if (AIM[room.tiles[cell]] || below >= room.tiles.length || isWall(below) || (x * 5 + y * 3) % 4 !== 1) continue
      const portrait = makePortrait(SELF_COLOURS[cell % SELF_COLOURS.length])
      portrait.position.set(x + 0.5, WALL * 0.5, y + 1.02)
      building.add(portrait)
      rise(portrait, cell)
    }
  }

  function furnish(tile, cell) {
    const [x, y] = place(cell)
    const spot = group(building, x + 0.5, 0, y + 0.5)
    if (cell === room.start) {
      part(spot, box(0.8, 0.03, 0.66, 0.015), paint('#a9774a', { roughness: 1 }), [0, 0.012, 0])
      part(spot, box(0.66, 0.03, 0.52, 0.015), paint('#c99a68', { roughness: 1 }), [0, 0.02, 0])
    }
    if (tile === 'E') exit = makeExit(spot)
    if (DOORS[tile]) buttons.push({ cell, cap: makeButton(spot, DOORS[tile]) })
    if ('ABC'.includes(tile)) {
      const door = DOORS[tile.toLowerCase()]
      if (!(isWall(cell - 1) && isWall(cell + 1))) spot.rotation.y = Math.PI / 2
      doors.push({ bit: door.bit, slab: makeDoor(spot, door), down: 0 })
    }
    if (tile === 'i' || tile === 'o') chutes.push({ isIn: tile === 'i', arrows: makeChute(spot, tile === 'i') })
    if (AIM[tile]) {
      const [dx, dy] = AIM[tile]
      spot.rotation.y = Math.atan2(dx, dy)
      makeLaser(spot)
      laser = { cell, dx, dy, yaw: spot.rotation.y }
    }
    if (spot.children.length) rise(spot, cell)
    else spot.removeFromParent()
  }

  // --- Who is where ---

  function facingAt(who, tick) {
    for (let at = tick; at >= 0; at--) {
      const key = keyAt(tapes[who], at)
      if (key !== KEY.wait) return key
    }
    return KEY.down
  }

  // Where the frames put a self right now.
  function poseOf(who) {
    const before = Math.min(Math.floor(time), frames.length - 1)
    const after = Math.min(before + 1, frames.length - 1)
    const passed = time - before
    const from = frames[before].selves[who]
    const to = frames[after].selves[who]
    const [fromX, fromY] = place(from.cell)
    const [toX, toY] = place(to.cell)
    const moving = from.cell !== to.cell && passed > 0
    const facing = facingAt(who, passed > 0 ? before : before - 1)
    let x = fromX + (toX - fromX) * passed + 0.5
    let z = fromY + (toY - fromY) * passed + 0.5
    if (to.bumped && passed > 0) {
      const lunge = Math.sin(passed * Math.PI) * 0.22
      x += LOOK[facing][0] * lunge
      z += LOOK[facing][1] * lunge
    }
    return { x, z, facing, moving, passed, zapped: passed > 0.6 ? to.zapped : from.zapped }
  }

  function moveCrew(seconds) {
    const { holder } = frameNow()
    const poses = tapes.map((_, who) => poseOf(who))
    crew.forEach((self, who) => {
      const pose = poses[who]
      self.root.visible = Boolean(pose)
      if (!pose) return
      // Selves on one tile stand side by side, so nobody disappears.
      const together = poses.filter((other) => Math.abs(other.x - pose.x) < 0.3 && Math.abs(other.z - pose.z) < 0.3)
      const place = together.indexOf(pose) - (together.length - 1) / 2
      self.aside = approach(self.aside, place * (together.length > 2 ? 0.26 : 0.36), 14, seconds)

      // What you see trails the frames a touch, which joins single steps into one smooth walk.
      const far = Math.hypot(pose.x - self.x, pose.z - self.z) > 1.6
      const rate = far ? 1000 : motion?.rewinding ? 45 : 26
      self.x = approach(self.x, pose.x, rate, seconds)
      self.z = approach(self.z, pose.z, rate, seconds)
      self.pace = approach(self.pace, pose.moving ? 1 : 0, pose.moving ? 30 : 10, seconds)
      if (pose.moving) self.stride += seconds * (motion?.rewinding ? -7 : 3.6)
      const [lookX, lookZ] = LOOK[pose.facing]
      const heading = Math.atan2(lookX, lookZ)
      // Standing still, everybody turns back towards you.
      self.yaw = turn(self.yaw, pose.moving ? heading : heading * 0.35, pose.moving ? 20 : 6, seconds)

      if (pose.moving) self.walked = true
      else if (self.walked) {
        self.walked = false
        self.squash.speed = -3
      }
      const squash = calm ? 1 : self.squash.move(seconds)
      const jump = mood === 'party' && !calm ? Math.abs(Math.sin(clock * 7 + who)) * 0.18 : 0
      const hop = pose.moving && !calm ? Math.abs(Math.sin(pose.passed * Math.PI)) * 0.1 : 0
      const born = calm ? 1 : Stage.popUp((clock - self.born) / 0.4)
      const size = Math.max(0.001, born) * 1.15
      self.root.position.set(self.x + self.aside, hop + jump + (1 - Math.min(born, 1)) * 1.2, self.z + place * 0.05)
      self.root.rotation.set(LEAN, self.yaw, 0)
      self.root.scale.set(size / Math.sqrt(squash), size * squash, size / Math.sqrt(squash))
      self.move({
        time: clock + who * 1.7, pace: self.pace, stride: self.stride, zapped: pose.zapped, cheer: mood === 'party' && !pose.zapped,
        blink: !pose.zapped && (clock + who * 0.9) % 3.4 < 0.12, carry: holder === who,
      })
    })

    const me = crew[currentSelf()]
    halo.visible = Boolean(me) && !motion?.rewinding && mood === 'play'
    if (me) {
      halo.position.set(me.x + me.aside, 0.035, me.z)
      halo.material.color.set(SELF_COLOURS[currentSelf()])
      halo.scale.setScalar(1 + Math.sin(clock * 4) * 0.05)
    }
  }

  function moveDuck(seconds) {
    const frame = frameNow()
    const holder = crew[frame.holder]
    const target = holder
      ? [holder.root.position.x, 1.02 + holder.root.position.y, holder.z - 0.24]
      : [...middle(frame.loot, 0.02 + (calm ? 0 : Math.abs(Math.sin(clock * 2.4)) * 0.1)).toArray()]
    const far = Math.hypot(target[0] - duckAt.x, target[2] - duckAt.z) > 1.6
    const rate = far && !holder ? 1000 : 22
    duckAt.x = approach(duckAt.x, target[0], rate, seconds)
    duckAt.y = approach(duckAt.y, target[1], rate, seconds)
    duckAt.z = approach(duckAt.z, target[2], rate, seconds)
    duck.position.set(duckAt.x, duckAt.y, duckAt.z)
    duck.rotation.set(LEAN, holder ? holder.yaw * 0.6 : clock * 1.2, holder ? Math.sin(clock * 5) * 0.06 : 0)
    duck.scale.setScalar(holder ? 1 : 1.25)
  }

  // --- The room itself ---

  function moveRoom(seconds) {
    const age = calm ? 9 : clock - opened
    if (age < 3 || calm) {
      raiseWalls(age)
      for (const { thing, delay } of rising) thing.scale.setScalar(Math.max(0.001, Stage.popUp((age - delay) / RISE)))
    }
    const frame = frameNow()
    for (const door of doors) {
      door.down = approach(door.down, frame.doors & door.bit ? 1 : 0, 14, seconds)
      door.slab.position.y = door.down * -0.7
    }
    for (const { cell, cap } of buttons) {
      const pressed = frame.selves.some((self) => self.cell === cell)
      cap.position.y = approach(cap.position.y, pressed ? 0.03 : 0.1, 20, seconds)
      cap.children[0].material.emissiveIntensity = pressed ? 0.6 : 0.15
    }
    for (const { isIn, arrows } of chutes) {
      arrows.forEach((arrow, i) => {
        const beat = Math.sin(clock * 5 - i * (isIn ? 1.2 : -1.2))
        for (const half of arrow.children) half.material.opacity = 0.55 + beat * 0.45
      })
    }
    if (exit) {
      const wanted = frame.holder >= 0
      exit.material.opacity = wanted ? 0.8 + Math.sin(clock * 7) * 0.2 : 0.65
      exit.position.y = 0.045 + (wanted && !calm ? (Math.sin(clock * 7) + 1) * 0.012 : 0)
    }
    moveBeam(frame)
  }

  function moveBeam(frame) {
    const on = Boolean(laser) && frame.beam > 0 && (calm || clock - opened > 0.9)
    beam.visible = on
    spark.visible = false
    if (!on) return
    const { cell, dx, dy, yaw } = laser
    const end = cell + (dx + dy * room.width) * frame.beam
    const blocked = frame.selves.some((self) => self.cell === end)
    const length = frame.beam + (blocked ? -0.8 : 0.0)
    const [x, y] = place(cell)
    beam.position.set(x + 0.5 + dx * 0.6, 0.3, y + 0.5 + dy * 0.6)
    beam.rotation.y = yaw
    beam.scale.set(0.85 + Math.sin(clock * 40) * 0.15, 0.85 + Math.sin(clock * 40) * 0.15, length)
    spark.visible = blocked
    spark.position.set(beam.position.x + dx * length, 0.3, beam.position.z + dy * length)
    spark.scale.setScalar(0.13 + Math.sin(clock * 50) * 0.04)
  }

  function movePointers() {
    const shown = !motion?.rewinding && mood === 'play'
    const bob = calm ? 0 : Math.abs(Math.sin(clock * 3.6)) * 0.16
    goal.visible = shown && pointer.cell !== null
    if (goal.visible) {
      const [x, y] = place(pointer.cell)
      const taken = frameNow().holder < 0 && frameNow().loot === pointer.cell
      goal.position.set(x + 0.5, (taken ? 0.75 : 0.42) + bob, y + 0.5)
    }
    const me = crew[currentSelf()]
    advice.visible = shown && Boolean(pointer.hintKey) && Boolean(me)
    if (advice.visible) {
      const [dx, dy] = LOOK[pointer.hintKey]
      // Upwards it has to clear the hat.
      const reach = (dy < 0 ? 1.4 : 0.95) + bob * 0.6
      advice.position.set(me.x + dx * reach, 0.25, me.z + dy * reach)
      // The arrow points down by itself, so lay it over towards the way to go.
      advice.rotation.set(-dy * Math.PI / 2, 0, dx * Math.PI / 2)
    }
  }

  // The camera leans after you. A rewind swings it round the room; a win lets it wander.
  const focus = new THREE.Vector3()
  function moveCamera() {
    const { rig } = stage
    const me = crew[Math.max(currentSelf(), 0)]
    rig.focus = focus.set(me.x, 0.3, me.z)
    const rewinding = Boolean(motion?.rewinding)
    const part = rewinding ? 1 - time / motion.from : 0
    rig.rate = rewinding ? 9 : 3.5
    const wander = mood !== 'play'
    rig.pull = mood === 'party' ? 0.6 : wander ? 0.25 : 0
    rig.zoom = rewinding ? 0.92 : mood === 'party' ? 1.4 : wander ? 1.1 : 1
    rig.pitch = wander ? -0.2 : 0
    rig.yaw = rewinding ? Math.sin(part * Math.PI) * 0.55 : wander ? Math.sin(clock * 0.45) * 0.4 : (me.x / room.width - 0.5) * 0.1
    if (calm) Object.assign(rig, { pull: 0, zoom: 1, pitch: 0, yaw: 0 })
  }

  // --- Words ---

  const overhead = (who) => () => {
    const { x, y, z } = crew[who].root.position
    return new THREE.Vector3(x, y + (frameNow().holder === who ? 1.55 : 1.15), z - 0.25)
  }

  function moveTag() {
    // The name tag would hide the tile behind it, so it goes away once you walk.
    const wanted = time < 0.5 && !motion?.rewinding && mood === 'play' && tapes.length > 0
    if (wanted && !you) you = stage.label('YOU', 'you', () => overhead(currentSelf())())
    if (!wanted && you) {
      you.remove()
      you = null
    }
  }

  // --- Every frame ---

  function advance(now) {
    if (!motion) return
    const part = Math.min(Math.max((now - motion.start) / motion.ms, 0), 1)
    time = motion.from + (motion.to - motion.from) * part
    if (part < 1) return
    const { done } = motion
    motion = null
    done?.()
  }

  function draw(now) {
    requestAnimationFrame(draw)
    const seconds = Math.min((now - lastDraw) / 1000, 0.1)
    lastDraw = now
    if (!room || frames.length === 0) return
    clock += seconds
    advance(now)
    document.body.classList.toggle('rewinding', Boolean(motion?.rewinding))
    moveRoom(seconds)
    moveCrew(seconds)
    moveDuck(seconds)
    movePointers()
    moveTag()
    moveCamera()
    stage.render(seconds)
  }
  requestAnimationFrame(draw)

  const faces = new Map()

  return {
    pointer,

    setRoom(next) {
      room = next
      frames = []
      tapes = []
      mood = 'play'
      stage.clear()
      you = null
      bubbles = []
      build()
    },

    // Shows a loop, standing still at `at` ticks.
    show(nextFrames, nextTapes, at) {
      frames = nextFrames
      tapes = nextTapes
      time = at
      motion = null
    },

    // Runs time from one tick to another. Backwards is a rewind.
    run(from, to, ms, done) {
      motion = { from, to, ms, done, start: performance.now(), rewinding: to < from }
    },

    busy: () => motion !== null,

    popIn(who) { crew[who].born = clock },

    say(who, text) {
      bubbles = bubbles.filter((bubble) => bubble.who !== who || bubble.remove())
      const bubble = stage.label(text, 'bubble', overhead(who), 1.8)
      bubbles.push({ who, remove: () => bubble.remove() })
    },

    hush() {
      for (const bubble of bubbles) bubble.remove()
      bubbles = []
    },

    shake(amount) { stage.shake(amount) },

    // Throws `count` bits of colour from the middle of a cell.
    burst(cell, count, colours, force = 3) {
      stage.burst(middle(cell, 0.4).toArray(), colours, count, force)
    },

    // 'party' after a win, 'film' while a finished heist plays back, or 'play'.
    setMood(next) { mood = next },

    confetti() {
      stage.confetti([room.width / 2, 3, room.height / 2], [room.width + 3, room.height + 3], PARTY)
    },

    // Draws the face of self number `who`.
    face(who, target) {
      if (!faces.has(who)) {
        const picture = document.createElement('canvas')
        picture.width = picture.height = target.width
        stage.portrait(makeSelf(SELF_COLOURS[who]).root, picture, { height: 0.74, middle: 0.63 })
        faces.set(who, picture)
      }
      target.getContext('2d').drawImage(faces.get(who), 0, 0)
    },
  }
}
