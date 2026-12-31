// Draws the cast and the furniture. Everything is measured in tiles: the caller scales the canvas
// so that one unit is one tile, and moves the origin to where the character's feet are.

const INK = '#1b1436'
const STEP_X = [0, 1, 0, -1]
const STEP_Y = [-1, 0, 1, 0]

const Art = {
  // `path` is a function that traces a shape; it is filled, then outlined if `line` is given.
  shape(ctx, fill, path, line = 0, stroke = INK) {
    ctx.beginPath()
    path()
    if (fill) {
      ctx.fillStyle = fill
      ctx.fill()
    }
    if (line) {
      ctx.lineWidth = line
      ctx.strokeStyle = stroke
      ctx.lineJoin = ctx.lineCap = 'round'
      ctx.stroke()
    }
  },

  oval(ctx, fill, x, y, rx, ry = rx, line = 0) {
    this.shape(ctx, fill, () => ctx.ellipse(x, y, rx, ry, 0, 0, Math.PI * 2), line)
  },

  box(ctx, fill, x, y, w, h, r = 0, line = 0) {
    this.shape(ctx, fill, () => ctx.roundRect(x, y, w, h, r), line)
  },

  shadow(ctx, width = .3) {
    this.oval(ctx, '#0a061a66', 0, 0, width, width * .35)
  },

  eyes(ctx, x, y, gap, size, look, color = '#fff') {
    for (const side of [-1, 1]) {
      this.oval(ctx, color, x + side * gap, y, size, size * 1.15)
      this.oval(ctx, INK, x + side * gap + look[0] * size * .45, y + look[1] * size * .45, size * .55)
    }
  },

  // `stride` runs 0..1 over a step and is 0 when standing. `variant` picks hair and skin.
  guard(ctx, { facing = 2, stride = 0, variant = 0, mood = 'calm' }) {
    const [skin, hair] = [['#f2b98c', '#6b3b1f'], ['#8d5636', '#22160f'], ['#ffd9b5', '#d9822b']][variant % 3]
    const bob = Math.abs(Math.sin(stride * Math.PI)) * .05
    const swing = Math.sin(stride * Math.PI * 2) * .07
    const [lookX, lookY] = [STEP_X[facing], STEP_Y[facing]]
    this.shadow(ctx)

    this.box(ctx, INK, -.17, -.12 + Math.min(0, swing), .14, .13, .05)
    this.box(ctx, INK, .03, -.12 - Math.max(0, swing), .14, .13, .05)

    ctx.save()
    ctx.translate(0, -bob - (mood === 'shocked' ? .06 : 0))
    this.box(ctx, '#2f6df0', -.24, -.44, .48, .36, .14, .035)
    if (facing !== 0) {
      this.oval(ctx, '#ffd23f', -.1 + lookX * .05, -.31, .045)
      this.box(ctx, '#1d3f9e', -.24, -.19, .48, .06)
    }

    // Head, then a face that slides towards where the guard looks.
    this.oval(ctx, facing === 0 ? hair : skin, 0, -.56, .22, .2, .035)
    if (facing !== 0) {
      const x = lookX * .08
      if (mood === 'shocked') this.eyes(ctx, x, -.57, .08, .065, [0, 0])
      else this.eyes(ctx, x, -.57, .08, .045, [lookX, lookY])
      this.shape(ctx, hair, () => {
        ctx.ellipse(x - .06, -.48, .075, .038, -.25, 0, Math.PI * 2)
        ctx.ellipse(x + .06, -.48, .075, .038, .25, 0, Math.PI * 2)
      })
    }

    // Cap with a badge.
    this.box(ctx, '#1d3f9e', -.23, -.78, .46, .15, .07, .035)
    if (facing !== 0) {
      this.box(ctx, INK, -.2 + lookX * .08, -.66, .4, .05, .025)
      this.oval(ctx, '#ffd23f', lookX * .1, -.72, .04)
    }

    if (mood === 'shocked') {
      this.shape(ctx, null, () => {
        ctx.moveTo(-.22, -.38)
        ctx.lineTo(-.36, -.62)
        ctx.moveTo(.22, -.38)
        ctx.lineTo(.36, -.62)
      }, .08, '#2f6df0')
    } else {
      this.torch(ctx, facing)
    }
    ctx.restore()
  },

  torch(ctx, facing) {
    if (facing === 0) return
    ctx.save()
    ctx.translate(STEP_X[facing] * .24 || .16, -.26)
    ctx.rotate(facing === 1 ? 0 : facing === 3 ? Math.PI : Math.PI / 2)
    this.box(ctx, '#4b4668', -.06, -.045, .16, .09, .03, .025)
    this.box(ctx, '#ffe89a', .09, -.06, .06, .12, .02, .025)
    ctx.restore()
  },

  camera(ctx, { facing = 2, time = 0 }) {
    this.shadow(ctx, .22)
    this.box(ctx, '#3b3560', -.04, -.42, .08, .42, .03, .03)
    ctx.save()
    ctx.translate(0, -.5)
    const [x, y] = [STEP_X[facing], STEP_Y[facing]]
    this.box(ctx, '#f4f0ff', -.24, -.17, .48, .34, .12, .035)
    if (facing === 0) {
      this.box(ctx, '#b9aee6', -.12, -.07, .24, .14, .04)
    } else {
      this.oval(ctx, INK, x * .12, y * .02, .13)
      this.oval(ctx, '#ff5470', x * .15, y * .04, .075)
      this.oval(ctx, '#fff', x * .15 + .03, y * .04 - .03, .022)
    }
    this.oval(ctx, Math.sin(time * 5) > 0 ? '#ff5470' : '#7a2440', -.16, -.21, .035)
    ctx.restore()
  },

  // A doorway; `locked` puts the door in it.
  frame(ctx, across, locked) {
    if (!locked) {
      ctx.save()
      ctx.setLineDash([.09, .08])
      this.box(ctx, '#ffb86b1f', -.4, -.4, .8, .8, .08)
      this.shape(ctx, null, () => ctx.roundRect(-.4, -.4, .8, .8, .08), .045, '#ffb86b')
      ctx.restore()
    }
    const posts = across ? [[-.5, -.5], [.38, -.5]] : [[-.5, -.5], [-.5, .3]]
    for (const [x, y] of posts) this.box(ctx, '#a9602c', x, y, across ? .12 : 1, across ? 1 : .2, .03, .025)
  },

  door(ctx) {
    this.box(ctx, '#d98141', -.4, -.72, .8, 1.12, .07, .04)
    this.box(ctx, '#b9652c', -.31, -.62, .62, .38, .04)
    this.box(ctx, '#b9652c', -.31, -.14, .62, .44, .04)
    this.shape(ctx, null, () => ctx.arc(0, -.2, .1, Math.PI, 0), .05, '#f4f0ff')
    this.box(ctx, '#ffd23f', -.15, -.2, .3, .25, .05, .035)
    this.oval(ctx, INK, 0, -.1, .035)
    this.box(ctx, INK, -.015, -.1, .03, .08)
  },

  diamond(ctx, time = 0, color = '#7df3ff') {
    const float = Math.sin(time * 2.4) * .03
    ctx.save()
    ctx.translate(0, -.42 + float)
    this.shape(ctx, color, () => {
      ctx.moveTo(-.2, -.06)
      ctx.lineTo(-.11, -.18)
      ctx.lineTo(.11, -.18)
      ctx.lineTo(.2, -.06)
      ctx.lineTo(0, .18)
      ctx.closePath()
    }, .035)
    this.shape(ctx, '#ffffffb0', () => {
      ctx.moveTo(-.08, -.06)
      ctx.lineTo(0, -.18)
      ctx.lineTo(.08, -.06)
      ctx.lineTo(0, .18)
      ctx.closePath()
    })
    this.shape(ctx, null, () => { ctx.moveTo(-.2, -.06); ctx.lineTo(.2, -.06) }, .02)
    ctx.restore()
    for (const i of [0, 1, 2]) {
      const pulse = Math.max(0, Math.sin(time * 3 + i * 2.1))
      this.star(ctx, [-.27, .28, .1][i], [-.55, -.38, -.74][i], .08 * pulse)
    }
  },

  star(ctx, x, y, size, color = '#fff') {
    this.shape(ctx, color, () => {
      for (let i = 0; i < 8; i++) {
        const reach = i % 2 ? size * .3 : size
        const angle = i * Math.PI / 4
        ctx.lineTo(x + Math.cos(angle) * reach, y + Math.sin(angle) * reach)
      }
    })
  },

  pedestal(ctx) {
    this.shadow(ctx, .36)
    this.box(ctx, '#8f2447', -.28, -.2, .56, .24, .06, .035)
    this.box(ctx, '#e0486f', -.32, -.27, .64, .13, .06, .035)
  },

  // Out for the count, or just asleep on the job.
  sleeper(ctx, { variant = 0, time = 0, bonked = false }) {
    ctx.save()
    ctx.translate(.3, -.02)
    ctx.rotate(-Math.PI / 2)
    this.guard(ctx, { facing: 0, variant })
    ctx.restore()
    for (const i of [0, 1, 2]) {
      if (bonked) {
        const angle = time * 4 + i * 2.1
        this.star(ctx, -.28 + Math.cos(angle) * .24, -.5 + Math.sin(angle) * .08, .1, '#ffd23f')
      } else {
        const rise = (time * .5 + i / 3) % 1
        ctx.save()
        ctx.globalAlpha *= 1 - rise
        ctx.font = `900 ${.16 + rise * .12}px system-ui, sans-serif`
        ctx.fillStyle = '#fff'
        ctx.fillText('z', -.2 + rise * .22, -.42 - rise * .4)
        ctx.restore()
      }
    }
  },

  // Drawn after whoever hides in it, so that only the eyes show.
  plant(ctx, hidden, time = 0) {
    this.shadow(ctx, .3)
    const sway = Math.sin(time * 1.6) * .02 + (hidden ? Math.sin(time * 14) * .008 : 0)
    for (const [x, y, size, color] of [
      [-.2, -.42, .2, '#2c8a4b'], [.2, -.42, .2, '#2c8a4b'], [0, -.62, .24, '#37a85c'],
      [-.12, -.38, .19, '#4cc274'], [.13, -.38, .19, '#4cc274'],
    ]) this.oval(ctx, color, x + sway * (-y * 3), y, size, undefined, .03)
    if (hidden) {
      this.box(ctx, '#2b2540', -.17, -.55, .34, .14, .07)
      this.eyes(ctx, 0, -.48, .08, .05, [Math.sin(time * 2), 0])
    }
    this.shape(ctx, '#c9683c', () => {
      ctx.moveTo(-.2, -.24)
      ctx.lineTo(.2, -.24)
      ctx.lineTo(.14, .02)
      ctx.lineTo(-.14, .02)
      ctx.closePath()
    }, .035)
    this.box(ctx, '#e08150', -.23, -.29, .46, .09, .03, .035)
  },

  key(ctx, time = 0) {
    this.shadow(ctx, .16)
    ctx.save()
    ctx.translate(0, -.36 + Math.sin(time * 3) * .04)
    ctx.rotate(.5)
    this.shape(ctx, null, () => ctx.arc(-.1, 0, .09, 0, Math.PI * 2), .13, INK)
    this.shape(ctx, null, () => { ctx.moveTo(0, 0); ctx.lineTo(.22, 0); ctx.lineTo(.22, .09); ctx.moveTo(.13, 0); ctx.lineTo(.13, .07) }, .12, INK)
    this.shape(ctx, null, () => ctx.arc(-.1, 0, .09, 0, Math.PI * 2), .06, '#ffd23f')
    this.shape(ctx, null, () => { ctx.moveTo(0, 0); ctx.lineTo(.22, 0); ctx.lineTo(.22, .09); ctx.moveTo(.13, 0); ctx.lineTo(.13, .07) }, .06, '#ffd23f')
    ctx.restore()
  },

  pan(ctx, time = 0, tilt = -.6) {
    ctx.save()
    ctx.translate(0, -.34 + Math.sin(time * 3 + 1) * .04)
    ctx.rotate(tilt)
    this.box(ctx, '#c9683c', .14, -.035, .28, .07, .03, .03)
    this.oval(ctx, '#4b4668', -.02, 0, .19, .19, .035)
    this.oval(ctx, '#2b2540', -.02, 0, .13)
    this.oval(ctx, '#8c86b3', -.07, -.05, .03)
    ctx.restore()
  },

  // The power button. `left` is how many steps the lights stay out.
  button(ctx, left) {
    this.box(ctx, '#4b4668', -.3, -.22, .6, .34, .08, .035)
    this.box(ctx, left ? '#7a2440' : '#ff5470', -.18, left ? -.24 : -.33, .36, left ? .12 : .2, .07, .035)
    if (!left) this.box(ctx, '#ff9db0', -.12, -.3, .16, .05, .02)
  },

  laser(ctx, flat, live, warn, time) {
    ctx.save()
    if (!flat) ctx.rotate(Math.PI / 2)
    if (live) {
      const glow = .1 + Math.sin(time * 20) * .02
      for (const y of [-.2, .02, .24]) {
        this.box(ctx, '#ff547055', -.5, y - glow, 1, glow * 2)
        this.box(ctx, '#ffd9df', -.5, y - .02, 1, .04)
      }
    } else {
      ctx.globalAlpha *= warn ? .55 + Math.sin(time * 18) * .4 : .35
      ctx.setLineDash([.06, .1])
      for (const y of [-.2, .02, .24]) {
        this.shape(ctx, null, () => { ctx.moveTo(-.5, y); ctx.lineTo(.5, y) }, .035, '#ff5470')
      }
    }
    ctx.restore()
  },

  // The perfect thief is a raccoon: nature already gave it the mask.
  // mood: 'sneak', 'smug' or 'sad'. `flip` faces it left. `loot` is the diamond's colour, if held.
  thief(ctx, { stride = 0, loot = null, pan = false, mood = 'sneak', flip = false, look = [.6, 0], time = 0 }) {
    const hop = Math.abs(Math.sin(stride * Math.PI)) * .09
    const swing = Math.sin(stride * Math.PI * 2) * .06
    this.shadow(ctx, .28)
    ctx.save()
    if (flip) ctx.scale(-1, 1)
    ctx.translate(0, -hop)

    // Ringed tail, waving behind.
    ctx.save()
    ctx.translate(-.2, -.14)
    ctx.rotate(Math.sin(time * 4) * .15)
    for (let i = 0; i < 5; i++) {
      this.oval(ctx, i % 2 ? '#2b2540' : '#9a95ad', -.05 - i * .055, -.02 - i * .07, .1 - i * .008, undefined, .025)
    }
    ctx.restore()

    this.box(ctx, '#2b2540', -.15, -.1 + Math.min(0, swing), .13, .11, .05)
    this.box(ctx, '#2b2540', .03, -.1 - Math.max(0, swing), .13, .11, .05)

    // Striped jumper.
    this.box(ctx, '#f4f0ff', -.2, -.38, .4, .31, .13, .035)
    ctx.save()
    ctx.beginPath()
    ctx.roundRect(-.185, -.365, .37, .28, .12)
    ctx.clip()
    for (const y of [-.32, -.22, -.12]) this.box(ctx, '#2b2540', -.2, y, .4, .05)
    ctx.restore()

    // Ears, head, mask.
    for (const side of [-1, 1]) {
      this.oval(ctx, '#9a95ad', side * .17, -.72, .085, .09, .035)
      this.oval(ctx, '#ffb3c4', side * .17, -.71, .04)
    }
    this.oval(ctx, '#b9b4ca', 0, -.54, .27, .22, .035)
    this.oval(ctx, '#f4f0ff', 0, -.45, .13, .09)
    this.shape(ctx, '#2b2540', () => {
      ctx.ellipse(-.115, -.555, .125, .085, -.2, 0, Math.PI * 2)
      ctx.ellipse(.115, -.555, .125, .085, .2, 0, Math.PI * 2)
    })
    if (mood === 'smug') {
      for (const side of [-1, 1]) {
        this.shape(ctx, null, () => ctx.arc(side * .11, -.535, .05, Math.PI * 1.1, Math.PI * 1.9), .035, '#fff')
      }
    } else {
      this.eyes(ctx, 0, -.555, .11, .055, mood === 'sad' ? [0, 1] : look)
    }
    this.oval(ctx, INK, 0, -.475, .035, .025)
    this.shape(ctx, null, () => {
      if (mood === 'sad') ctx.arc(0, -.37, .05, Math.PI * 1.2, Math.PI * 1.8)
      else ctx.arc(.01, -.45, .07, .15 * Math.PI, .85 * Math.PI)
    }, .025)
    if (mood === 'sad') this.oval(ctx, '#7df3ff', .17, -.45 + (time * .5 % 1) * .2, .025, .04)
    ctx.restore()

    if (loot) {
      ctx.save()
      ctx.translate(0, .16 - hop)
      this.diamond(ctx, time, loot)
      ctx.restore()
    }
    if (pan) {
      ctx.save()
      ctx.translate(flip ? -.26 : .26, -.12 - hop)
      ctx.scale(flip ? -.8 : .8, .8)
      this.pan(ctx, time, -1.1)
      ctx.restore()
    }
  },

  ghost(ctx, { loot = false, time = 0, alpha = 1, flip = false }) {
    ctx.save()
    ctx.globalAlpha *= alpha
    if (flip) ctx.scale(-1, 1)
    ctx.translate(0, Math.sin(time * 6) * .03)
    const body = loot ? '#ffe69a' : '#b8ffe3'
    this.shape(ctx, body, () => {
      ctx.moveTo(-.2, -.04)
      ctx.lineTo(-.22, -.42)
      ctx.lineTo(-.2, -.66)
      ctx.lineTo(-.08, -.58)
      ctx.lineTo(.08, -.58)
      ctx.lineTo(.2, -.66)
      ctx.lineTo(.22, -.42)
      ctx.lineTo(.2, -.04)
      ctx.quadraticCurveTo(.13, -.14, .07, -.03)
      ctx.quadraticCurveTo(0, -.14, -.07, -.03)
      ctx.quadraticCurveTo(-.13, -.14, -.2, -.04)
    }, .05, body)
    this.box(ctx, '#205c56', -.2, -.48, .4, .13, .065)
    this.oval(ctx, '#fff', -.08, -.415, .035)
    this.oval(ctx, '#fff', .1, -.415, .035)
    ctx.restore()
  },

  // Little framed pictures for the walls.
  painting(ctx, index) {
    this.box(ctx, '#ffd23f', -.2, -.13, .4, .26, .02, .025)
    const [x, y, w, h] = [-.16, -.09, .32, .18]
    if (index % 4 === 0) {
      this.box(ctx, '#7a8f4a', x, y, w, h)
      this.oval(ctx, '#f2d1a0', 0, .01, .05, .06)
      this.shape(ctx, '#2a1a12', () => ctx.arc(0, -.02, .065, Math.PI, 0))
    } else if (index % 4 === 1) {
      this.box(ctx, '#f4f0ff', x, y, w, h)
      this.box(ctx, '#ff5470', x, y, .13, .1)
      this.box(ctx, '#2f6df0', .06, .02, .1, .07)
      this.box(ctx, '#ffd23f', .06, y, .1, .06)
      this.box(ctx, INK, -.03, y, .02, h)
      this.box(ctx, INK, x, .01, w, .02)
    } else if (index % 4 === 2) {
      this.box(ctx, '#2b3f8f', x, y, w, h)
      this.oval(ctx, '#ffe27a', .07, -.035, .035)
      this.oval(ctx, '#9fc4ff', -.06, .0, .05, .02)
      this.box(ctx, '#16224f', x, .05, w, .04)
    } else {
      this.box(ctx, '#ffb86b', x, y, w, h)
      this.box(ctx, '#f4f0ff', -.05, -.03, .1, .1, .01)
      this.box(ctx, '#d94a3a', -.05, .0, .1, .04)
    }
  },
}
