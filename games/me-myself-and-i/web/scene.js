// The stage. It holds the frames of one loop, moves smoothly between them, and draws the room.
// Time is measured in ticks: 2.5 is halfway between frame 2 and frame 3.

const AIM = { '^': [0, -1], v: [0, 1], '<': [-1, 0], '>': [1, 0] }
const CROP = 0.45
const calm = matchMedia('(prefers-reduced-motion: reduce)').matches

function createScene(canvas) {
  const g = canvas.getContext('2d')
  let room = null
  let frames = []
  let tapes = []
  let time = 0
  let motion = null
  let size = 48
  let left = 0
  let top = 0
  let shake = 0
  let lastDraw = 0
  const doorOpen = { a: 0, b: 0, c: 0 }
  const buttonDown = {}
  const spread = []
  const born = []
  let bubbles = []
  let bits = []

  // What the game wants pointed out: a cell for the arrow, and a key for the hint.
  const pointer = { cell: null, hintKey: null }

  const isWall = (cell) => '#^v<>'.includes(room.tiles[cell])
  const place = (cell) => [cell % room.width, Math.floor(cell / room.width)]
  const currentSelf = () => tapes.length - 1

  function fit() {
    const box = canvas.getBoundingClientRect()
    const ratio = Math.min(devicePixelRatio || 1, 3)
    canvas.width = Math.round(box.width * ratio)
    canvas.height = Math.round(box.height * ratio)
    g.setTransform(ratio, 0, 0, ratio, 0, 0)
    if (!room) return
    // The outer wall is drawn half as thick as a tile, which leaves more space for the room.
    const across = room.width - 2 * CROP
    const down = room.height - 2 * CROP
    size = Math.floor(Math.min(box.width / across, box.height / down))
    left = (box.width - size * room.width) / 2
    top = (box.height - size * room.height) / 2
  }
  new ResizeObserver(fit).observe(canvas)

  // Where a self is at the moment, and how it looks.
  function poseOf(who) {
    const before = Math.min(Math.floor(time), frames.length - 1)
    const after = Math.min(before + 1, frames.length - 1)
    const part = time - before
    const from = frames[before].selves[who]
    const to = frames[after].selves[who]
    const [fromX, fromY] = place(from.cell)
    const [toX, toY] = place(to.cell)
    const ease = part * part * (3 - 2 * part)
    const moving = from.cell !== to.cell
    let x = fromX + (toX - fromX) * ease
    let y = fromY + (toY - fromY) * ease
    const facing = facingAt(who, part > 0 ? before : before - 1)
    if (to.bumped && part > 0) {
      const lunge = Math.sin(part * Math.PI) * 0.2
      x += LOOK[facing][0] * lunge
      y += LOOK[facing][1] * lunge
    }
    return {
      x, y, facing,
      stride: moving ? part : 0,
      hop: moving && !calm ? Math.sin(part * Math.PI) : 0,
      zapped: part > 0.6 ? to.zapped : from.zapped,
      colour: SELF_COLOURS[who],
    }
  }

  function facingAt(who, tick) {
    for (let at = tick; at >= 0; at--) {
      const key = keyAt(tapes[who], at)
      if (key !== KEY.wait) return key
    }
    return KEY.down
  }

  // Selves on one tile stand side by side, so nobody disappears.
  function spreadOut(poses, step) {
    poses.forEach((pose, who) => {
      const together = poses.filter((p) => Math.abs(p.x - pose.x) < 0.3 && Math.abs(p.y - pose.y) < 0.3)
      const goal = (together.indexOf(pose) - (together.length - 1) / 2) * (together.length > 2 ? 0.2 : 0.3)
      spread[who] = (spread[who] ?? 0) + (goal - (spread[who] ?? 0)) * step
      pose.x += spread[who]
      pose.y += (together.indexOf(pose) - (together.length - 1) / 2) * 0.06
    })
  }

  const toScreen = (x, y) => [left + (x + 0.5) * size, top + (y + 0.8) * size]

  function drawFloor(now) {
    for (let cell = 0; cell < room.tiles.length; cell++) {
      if (isWall(cell)) continue
      const [cx, cy] = place(cell)
      const x = left + cx * size
      const y = top + cy * size
      const tile = room.tiles[cell]
      g.fillStyle = (cx + cy) % 2 ? '#ecd3a4' : '#f5e1b9'
      g.fillRect(x, y, size + 0.5, size + 0.5)
      if (isWall(cell - room.width)) {
        g.fillStyle = 'rgba(42, 31, 61, 0.16)'
        g.fillRect(x, y, size + 0.5, size * 0.13)
      }
      if (cell === room.start) {
        roundRect(g, x + size * 0.1, y + size * 0.3, size * 0.8, size * 0.6, size * 0.08, '#b98b5e')
        roundRect(g, x + size * 0.16, y + size * 0.36, size * 0.68, size * 0.48, size * 0.05, '#cfa274')
      }
      if (tile === 'E') drawExit(g, x, y, size, 0.5 + 0.5 * Math.sin(now / 350))
      if (DOORS[tile]) drawButton(g, x + size / 2, y + size * 0.62, size, DOORS[tile], buttonDown[cell] ?? 0)
      if (tile === 'i' || tile === 'o') drawChute(g, x + size / 2, y + size * 0.58, size, tile === 'i', now)
    }
  }

  function drawWall(cell) {
    const [cx, cy] = place(cell)
    const x = left + cx * size
    const y = top + cy * size
    const below = cell + room.width
    const hasFace = below < room.tiles.length && !isWall(below)
    g.fillStyle = '#5a4585'
    g.fillRect(x - 0.3, y - 0.3, size + 0.6, size + 0.6)
    if (!hasFace) return
    g.fillStyle = '#3d2d60'
    g.fillRect(x - 0.3, y + size * 0.46, size + 0.6, size * 0.54)
    g.fillStyle = '#7059a3'
    g.fillRect(x - 0.3, y + size * 0.42, size + 0.6, size * 0.05)
    if (AIM[room.tiles[cell]]) drawLaserEye(x, y)
    else if ((cx * 5 + cy * 3) % 4 === 1) drawPortrait(x, y)
  }

  function drawLaserEye(x, y) {
    roundRect(g, x + size * 0.24, y + size * 0.5, size * 0.52, size * 0.42, size * 0.1, '#cfd3e1')
    oval(g, x + size * 0.5, y + size * 0.74, size * 0.13, size * 0.13, '#ff2d4b')
    oval(g, x + size * 0.46, y + size * 0.7, size * 0.04, size * 0.04, '#fff')
  }

  // The museum only hangs pictures of you.
  function drawPortrait(x, y) {
    roundRect(g, x + size * 0.3, y + size * 0.54, size * 0.4, size * 0.36, size * 0.03, '#d9a441')
    g.fillStyle = '#9fd8cf'
    g.fillRect(x + size * 0.35, y + size * 0.59, size * 0.3, size * 0.26)
    oval(g, x + size * 0.5, y + size * 0.76, size * 0.08, size * 0.085, '#f3c49b')
    g.fillStyle = INK
    g.fillRect(x + size * 0.42, y + size * 0.72, size * 0.16, size * 0.045)
  }

  function drawBeam(frame, now) {
    const laser = room.tiles.findIndex((tile) => AIM[tile])
    if (laser < 0 || frame.beam === 0) return
    const [dx, dy] = AIM[room.tiles[laser]]
    const [cx, cy] = place(laser)
    const end = laser + (dx + dy * room.width) * frame.beam
    const blocked = frame.selves.some((self) => self.cell === end)
    const length = frame.beam + (blocked ? -0.35 : 0.5)
    const x = left + (cx + 0.5) * size
    const y = top + (cy + (dy ? 0.75 : 0.5)) * size
    const endX = x + dx * length * size
    const endY = y + dy * (length - 0.25) * size
    const flicker = 0.75 + 0.25 * Math.sin(now / 45)
    g.lineCap = 'round'
    for (const [width, colour] of [[0.24, 'rgba(255,45,75,0.22)'], [0.11, '#ff2d4b'], [0.04, '#fff']]) {
      g.strokeStyle = colour
      g.lineWidth = size * width * flicker
      g.beginPath()
      g.moveTo(x, y)
      g.lineTo(endX, endY)
      g.stroke()
    }
    if (blocked) oval(g, endX, endY, size * 0.16 * flicker, size * 0.12 * flicker, 'rgba(255,240,200,0.9)')
  }

  function drawCrew(poses, row, now) {
    const frame = frames[Math.round(time)]
    poses.forEach((pose, who) => {
      if (Math.round(pose.y) !== row) return
      const [x, y] = toScreen(pose.x, pose.y)
      const age = Math.min(Math.max((now - (born[who] ?? 0)) / 260, 0), 1)
      const pop = age < 1 ? 0.3 + 0.7 * age + Math.sin(age * Math.PI) * 0.25 : 1
      pose.breath = calm ? 0 : Math.sin(now / 420 + who * 1.7)
      pose.blink = !pose.zapped && (now + who * 900) % 3400 < 120
      drawSelf(g, x, y, size * pop, pose)
      const headY = y - size * (0.8 + pose.hop * 0.14)
      if (frame.holder === who) drawDuck(g, x, headY + size * 0.02, size * 0.86)
      if (who === currentSelf() && !motion?.rewinding) {
        drawYou(x, headY - size * (frame.holder === who ? 0.38 : 0.1) + Math.sin(now / 260) * size * 0.03)
      }
    })
  }

  // The name tag would hide the tile behind it, so once you walk it shrinks to a small marker.
  function drawYou(x, y) {
    if (time > 0.5) {
      g.beginPath()
      g.moveTo(x - size * 0.11, y - size * 0.13)
      g.lineTo(x + size * 0.11, y - size * 0.13)
      g.lineTo(x, y)
      g.closePath()
      g.lineJoin = 'round'
      g.lineWidth = size * 0.07
      g.strokeStyle = INK
      g.stroke()
      g.fillStyle = '#fffaf0'
      g.fill()
      return
    }
    const px = Math.max(11, size * 0.21)
    g.font = `800 ${px}px ${FONT}`
    const w = g.measureText('YOU').width + px
    roundRect(g, x - w / 2, y - px * 1.65, w, px * 1.35, px * 0.5, INK)
    g.fillStyle = '#fffaf0'
    g.textAlign = 'center'
    g.textBaseline = 'middle'
    g.fillText('YOU', x, y - px * 0.94)
  }

  function drawLoot(now) {
    const frame = frames[Math.round(time)]
    if (frame.holder >= 0) return
    const [cx, cy] = place(frame.loot)
    const [x, y] = toScreen(cx, cy)
    const glow = 0.5 + 0.5 * Math.sin(now / 300)
    oval(g, x, y - size * 0.18, size * (0.36 + glow * 0.05), size * (0.34 + glow * 0.05), 'rgba(255, 240, 150, 0.5)')
    drawDuck(g, x, y - (calm ? 0 : glow * size * 0.05), size * 1.1)
  }

  function drawPointers(poses, now) {
    if (motion?.rewinding) return
    const bob = Math.abs(Math.sin(now / 280)) * size * 0.14
    if (pointer.cell !== null) {
      const [cx, cy] = place(pointer.cell)
      drawArrow(left + (cx + 0.5) * size, top + (cy - 0.08) * size - bob, Math.PI / 2, '#ff5d3a')
    }
    if (pointer.hintKey) {
      const me = poses[currentSelf()]
      const [dx, dy] = LOOK[pointer.hintKey]
      const reach = 0.72 + bob / size
      const x = left + (me.x + 0.5 + dx * reach) * size
      const y = top + (me.y + 0.5 + dy * reach) * size
      drawArrow(x, y, Math.atan2(dy, dx), '#1f9d61')
    }
  }

  // An arrow whose tip is at (x, y).
  function drawArrow(x, y, angle, colour) {
    g.save()
    g.translate(x, y)
    g.rotate(angle)
    g.beginPath()
    g.moveTo(size * 0.06, 0)
    g.lineTo(-size * 0.24, -size * 0.24)
    g.lineTo(-size * 0.24, -size * 0.1)
    g.lineTo(-size * 0.48, -size * 0.1)
    g.lineTo(-size * 0.48, size * 0.1)
    g.lineTo(-size * 0.24, size * 0.1)
    g.lineTo(-size * 0.24, size * 0.24)
    g.closePath()
    g.lineJoin = 'round'
    g.lineWidth = size * 0.1
    g.strokeStyle = '#fffaf0'
    g.stroke()
    g.fillStyle = colour
    g.fill()
    g.restore()
  }

  function drawBits(seconds) {
    bits = bits.filter((bit) => (bit.life -= seconds) > 0)
    for (const bit of bits) {
      bit.x += bit.vx * seconds
      bit.y += bit.vy * seconds
      bit.vy += bit.weight * seconds
      g.globalAlpha = Math.min(bit.life * 2, 1)
      g.fillStyle = bit.colour
      g.fillRect(left + bit.x * size, top + bit.y * size, bit.size * size, bit.size * size)
    }
    g.globalAlpha = 1
  }

  function drawTape(width, height, now) {
    g.fillStyle = 'rgba(80, 60, 200, 0.16)'
    g.fillRect(left, top, size * room.width, size * room.height)
    g.fillStyle = 'rgba(255, 255, 255, 0.10)'
    for (let y = top + ((now / 12) % 9); y < top + size * room.height; y += 9) {
      g.fillRect(left, y, size * room.width, 3)
    }
    g.fillStyle = '#fffaf0'
    g.font = `800 ${size}px ${FONT}`
    g.textAlign = 'center'
    g.textBaseline = 'middle'
    g.fillText('◀◀', width / 2, height / 2)
  }

  function advance(now) {
    if (!motion) return
    const part = Math.min(Math.max((now - motion.start) / motion.ms, 0), 1)
    time = motion.from + (motion.to - motion.from) * part
    if (part < 1) return
    const { done } = motion
    motion = null
    done?.()
  }

  function settle(seconds) {
    const frame = frames[Math.round(time)]
    const speed = 1 - Math.exp(-seconds * 16)
    for (const name in DOORS) {
      const goal = frame.doors & DOORS[name].bit ? 1 : 0
      doorOpen[name] += (goal - doorOpen[name]) * speed
    }
    room.tiles.forEach((tile, cell) => {
      if (!DOORS[tile]) return
      const goal = frame.selves.some((self) => self.cell === cell) ? 1 : 0
      buttonDown[cell] = (buttonDown[cell] ?? 0) + (goal - (buttonDown[cell] ?? 0)) * speed
    })
    shake *= Math.exp(-seconds * 9)
    return speed
  }

  function draw(now) {
    requestAnimationFrame(draw)
    const seconds = Math.min((now - lastDraw) / 1000, 0.05)
    lastDraw = now
    if (!room || frames.length === 0) return
    advance(now)
    const speed = settle(seconds)
    const width = canvas.clientWidth
    const height = canvas.clientHeight
    g.clearRect(0, 0, width, height)
    g.save()
    if (!calm) g.translate(Math.sin(now / 17) * shake * size, Math.cos(now / 13) * shake * size)

    const poses = tapes.map((_, who) => poseOf(who))
    spreadOut(poses, speed)
    g.save()
    clipToRoom()
    drawFloor(now)
    for (let row = 0; row < room.height; row++) {
      for (let x = 0; x < room.width; x++) {
        const cell = row * room.width + x
        const tile = room.tiles[cell]
        if (isWall(cell)) drawWall(cell)
        const door = 'ABC'.includes(tile) ? tile.toLowerCase() : null
        if (door) drawDoor(g, left + x * size, top + row * size, size, DOORS[door], doorOpen[door])
      }
      if (row === 0) drawBeam(frames[Math.round(time)], now)
      if (row === place(frames[Math.round(time)].loot)[1]) drawLoot(now)
      drawCrew(poses, row, now)
    }
    if (motion?.rewinding) drawTape(width, height, now)
    g.restore()
    drawBits(seconds)
    drawPointers(poses, now)
    drawBubbles(poses, now, width)
    g.restore()
  }

  function clipToRoom() {
    const edge = size * CROP
    g.beginPath()
    g.roundRect(left + edge, top + edge, size * room.width - edge * 2, size * room.height - edge * 2, size * 0.22)
    g.clip()
  }

  function drawBubbles(poses, now, width) {
    bubbles = bubbles.filter((bubble) => bubble.until > now && poses[bubble.who])
    for (const { who, text } of bubbles) {
      const [x, y] = toScreen(poses[who].x, poses[who].y)
      drawBubble(g, x, y - size * 0.95, size, text, width)
    }
  }

  requestAnimationFrame(draw)

  return {
    pointer,

    setRoom(next) {
      room = next
      bubbles = []
      bits = []
      spread.length = 0
      born.length = 0
      fit()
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

    popIn(who) { born[who] = performance.now() },

    say(who, text) {
      bubbles = bubbles.filter((bubble) => bubble.who !== who)
      bubbles.push({ who, text, until: performance.now() + 1700 })
    },

    hush() { bubbles = [] },

    shake(amount) { shake = amount },

    // Throws `count` bits of colour from the middle of a cell.
    burst(cell, count, colours, force = 3) {
      const [cx, cy] = place(cell)
      for (let i = 0; i < (calm ? count / 4 : count); i++) {
        const angle = Math.random() * Math.PI * 2
        const speed = force * (0.3 + Math.random() * 0.7)
        bits.push({
          x: cx + 0.5,
          y: cy + 0.4,
          vx: Math.cos(angle) * speed,
          vy: Math.sin(angle) * speed - force * 0.5,
          weight: 7,
          life: 0.5 + Math.random() * 0.7,
          size: 0.06 + Math.random() * 0.08,
          colour: colours[i % colours.length],
        })
      }
    },
  }
}
