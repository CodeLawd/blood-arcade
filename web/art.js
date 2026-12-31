// Draws single things: a robber, the duck, a door. Each is drawn at a point, `size` is one tile.

const INK = '#1f1730'
const SELF_COLOURS = ['#ff9f1c', '#17b8a6', '#a05cf0', '#f472b6']
const DOORS = {
  a: { bit: 1, colour: '#e63946', dark: '#a11f2c', shape: 'circle' },
  b: { bit: 2, colour: '#2f7df6', dark: '#1a4fae', shape: 'triangle' },
  c: { bit: 4, colour: '#8a5cf6', dark: '#5a34b8', shape: 'square' },
}

function roundRect(g, x, y, w, h, r, fill) {
  g.beginPath()
  g.roundRect(x, y, w, h, r)
  g.fillStyle = fill
  g.fill()
}

function oval(g, x, y, rx, ry, fill) {
  g.beginPath()
  g.ellipse(x, y, Math.max(rx, 0), Math.max(ry, 0), 0, 0, Math.PI * 2)
  g.fillStyle = fill
  g.fill()
}

// The mark that pairs a button with its door, for anyone who cannot rely on colour.
function drawShape(g, shape, x, y, r, fill) {
  g.beginPath()
  if (shape === 'circle') g.arc(x, y, r, 0, Math.PI * 2)
  if (shape === 'square') g.rect(x - r, y - r, r * 2, r * 2)
  if (shape === 'triangle') {
    g.moveTo(x, y - r * 1.1)
    g.lineTo(x + r * 1.1, y + r * 0.8)
    g.lineTo(x - r * 1.1, y + r * 0.8)
    g.closePath()
  }
  g.fillStyle = fill
  g.fill()
}

const LOOK = { 0: [0, 0], 1: [0, -1], 2: [1, 0], 3: [0, 1], 4: [-1, 0] }

// A robber whose feet are at (x, y). `pose` has: colour, facing, stride 0..1, hop 0..1, zapped,
// blink, breath -1..1.
function drawSelf(g, x, y, size, pose) {
  const [lookX, lookY] = LOOK[pose.facing]
  const wide = size * 0.54
  const tall = size * (0.74 + pose.breath * 0.012 + pose.hop * 0.05)
  oval(g, x, y, size * 0.27, size * 0.09, 'rgba(31, 23, 48, 0.28)')

  g.save()
  g.translate(x, y - pose.hop * size * 0.14)
  const swing = Math.sin(pose.stride * Math.PI * 2) * size * 0.07
  oval(g, -wide * 0.24, -size * 0.02 - Math.max(swing, 0), size * 0.1, size * 0.065, INK)
  oval(g, wide * 0.24, -size * 0.02 + Math.min(swing, 0), size * 0.1, size * 0.065, INK)

  // Body and head are one rounded shape: striped shirt below, face above.
  g.save()
  g.beginPath()
  g.roundRect(-wide / 2, -tall, wide, tall * 0.96, wide * 0.46)
  g.clip()
  g.fillStyle = pose.zapped ? '#4a4252' : '#f3c49b'
  g.fillRect(-wide / 2, -tall, wide, tall)
  g.fillStyle = pose.zapped ? '#5b5263' : '#fffaf0'
  g.fillRect(-wide / 2, -tall * 0.44, wide, tall)
  g.fillStyle = INK
  for (let i = 0; i < 3; i++) g.fillRect(-wide / 2, -tall * (0.36 - i * 0.14), wide, tall * 0.065)
  g.fillRect(-wide / 2, -tall * 0.72 + lookY * size * 0.02, wide, tall * 0.2)
  g.restore()

  drawEyes(g, lookX * size * 0.035, -tall * 0.62 + lookY * size * 0.03, size, pose)
  if (pose.zapped) drawBurntHair(g, -tall, size)
  else drawHat(g, -tall, wide, size, pose.colour)
  g.restore()
}

function drawEyes(g, dx, y, size, pose) {
  for (const side of [-1, 1]) {
    const x = side * size * 0.115 + dx
    const open = pose.blink ? 0.012 : 0.066
    oval(g, x, y, size * 0.066, size * open, '#fff')
    if (!pose.blink) oval(g, x + dx * 0.7, y, size * 0.03, size * (pose.zapped ? 0.015 : 0.034), INK)
  }
}

function drawHat(g, top, wide, size, colour) {
  g.beginPath()
  g.moveTo(-wide * 0.5, top + size * 0.15)
  g.bezierCurveTo(-wide * 0.5, top - size * 0.13, wide * 0.5, top - size * 0.13, wide * 0.5, top + size * 0.15)
  g.closePath()
  g.fillStyle = colour
  g.fill()
  roundRect(g, -wide * 0.54, top + size * 0.09, wide * 1.08, size * 0.085, size * 0.04, colour)
  roundRect(g, -wide * 0.54, top + size * 0.09, wide * 1.08, size * 0.085, size * 0.04, 'rgba(0,0,0,0.16)')
  oval(g, 0, top - size * 0.065, size * 0.065, size * 0.06, '#fffaf0')
}

function drawBurntHair(g, top, size) {
  g.strokeStyle = INK
  g.lineWidth = size * 0.045
  g.lineCap = 'round'
  g.beginPath()
  for (let i = -3; i <= 3; i++) {
    g.moveTo(i * size * 0.06, top + size * 0.06)
    g.lineTo(i * size * 0.095, top - size * (0.13 - Math.abs(i) * 0.015))
  }
  g.stroke()
}

// The loot. (x, y) is the middle of its base.
function drawDuck(g, x, y, size) {
  const gold = '#ffc928'
  oval(g, x, y, size * 0.2, size * 0.06, 'rgba(31, 23, 48, 0.25)')
  oval(g, x - size * 0.02, y - size * 0.12, size * 0.21, size * 0.13, gold)
  g.beginPath()
  g.moveTo(x - size * 0.2, y - size * 0.16)
  g.lineTo(x - size * 0.29, y - size * 0.27)
  g.lineTo(x - size * 0.08, y - size * 0.22)
  g.fill()
  oval(g, x + size * 0.1, y - size * 0.29, size * 0.12, size * 0.115, gold)
  oval(g, x + size * 0.235, y - size * 0.27, size * 0.07, size * 0.035, '#f4701f')
  oval(g, x + size * 0.13, y - size * 0.32, size * 0.022, size * 0.026, INK)
  oval(g, x - size * 0.05, y - size * 0.13, size * 0.1, size * 0.055, '#e8a90c')
  oval(g, x + size * 0.06, y - size * 0.35, size * 0.03, size * 0.018, '#fff3bf')
}

// `down` is 0 when raised and 1 when somebody stands on it.
function drawButton(g, x, y, size, door, down) {
  const lift = size * 0.1 * (1 - down)
  oval(g, x, y + size * 0.03, size * 0.36, size * 0.25, 'rgba(31, 23, 48, 0.3)')
  oval(g, x, y, size * 0.32, size * 0.22, door.dark)
  oval(g, x, y - lift, size * 0.32, size * 0.22, door.colour)
  drawShape(g, door.shape, x, y - lift, size * 0.09, 'rgba(255,255,255,0.9)')
}

// (x, y) is the tile's top left corner. `open` runs from 0 to 1.
function drawDoor(g, x, y, size, door, open) {
  roundRect(g, x + size * 0.04, y + size * 0.62, size * 0.92, size * 0.34, size * 0.06, 'rgba(31,23,48,0.22)')
  const height = size * 1.16 * (1 - open * 0.86)
  const top = y - size * 0.24
  roundRect(g, x + size * 0.03, top, size * 0.94, height, size * 0.09, door.dark)
  roundRect(g, x + size * 0.03, top, size * 0.94, Math.max(height - size * 0.1, size * 0.08), size * 0.09, door.colour)
  if (open < 0.5) {
    drawShape(g, door.shape, x + size / 2, y + size * 0.28, size * 0.17, 'rgba(255,255,255,0.92)')
  }
}

function drawChute(g, x, y, size, isIn, time) {
  oval(g, x, y, size * 0.4, size * 0.29, '#f2b90f')
  oval(g, x, y, size * 0.32, size * 0.22, INK)
  g.strokeStyle = '#f2b90f'
  g.lineWidth = size * 0.055
  g.lineCap = 'round'
  g.lineJoin = 'round'
  const drift = ((time / 900) % 1) * size * 0.08 * (isIn ? 1 : -1)
  const tip = size * 0.07 * (isIn ? 1 : -1)
  for (const row of [-0.07, 0.05]) {
    g.beginPath()
    g.moveTo(x - size * 0.1, y + row * size + drift - tip / 2)
    g.lineTo(x, y + row * size + drift + tip / 2)
    g.lineTo(x + size * 0.1, y + row * size + drift - tip / 2)
    g.stroke()
  }
}

function drawExit(g, x, y, size, glow) {
  roundRect(g, x + size * 0.06, y + size * 0.06, size * 0.88, size * 0.88, size * 0.12, '#1f9d61')
  roundRect(g, x + size * 0.12, y + size * 0.12, size * 0.76, size * 0.76, size * 0.09, `rgba(116, 240, 170, ${0.3 + glow * 0.5})`)
  g.fillStyle = '#fff'
  g.font = `800 ${size * 0.27}px ${FONT}`
  g.textAlign = 'center'
  g.textBaseline = 'middle'
  g.fillText('EXIT', x + size / 2, y + size * 0.52)
}

const FONT = '"Arial Rounded MT Bold", ui-rounded, "SF Pro Rounded", Nunito, system-ui, sans-serif'

// A speech bubble whose tail points down at (x, y), kept inside `width`.
function drawBubble(g, x, y, size, text, width) {
  const px = Math.max(12, Math.min(size * 0.27, 19))
  g.font = `700 ${px}px ${FONT}`
  const w = g.measureText(text).width + px * 1.3
  const h = px * 1.9
  const left = Math.max(4, Math.min(x - w / 2, width - w - 4))
  const top = Math.max(2, y - h - px * 0.5)
  roundRect(g, left, top, w, h, h * 0.42, '#fffaf0')
  g.beginPath()
  g.moveTo(x - px * 0.4, top + h - 1)
  g.lineTo(x, top + h + px * 0.5)
  g.lineTo(x + px * 0.4, top + h - 1)
  g.fill()
  g.fillStyle = INK
  g.textAlign = 'center'
  g.textBaseline = 'middle'
  g.fillText(text, left + w / 2, top + h * 0.53)
}
