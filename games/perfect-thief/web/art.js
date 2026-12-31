// Builds the cast and the furniture from simple shapes. One unit is one tile, the feet stand at
// the origin, and everybody faces the camera (+z) until something turns them.

const INK = '#1b1436'
const FUR = '#b9b4ca'
const DARK_FUR = '#2f2846'
const STEP_X = [0, 1, 0, -1]
const STEP_Y = [-1, 0, 1, 0]
const { part, group, ball, box, pill, drum, ring, line, glow, paint } = Stage

const Art = {
  // Two eyes. Returns the pupils, to be moved by `gaze`.
  eyes(parent, y, z, gap, size) {
    return [-1, 1].map(side => {
      part(parent, ball, '#ffffff', [side * gap, y, z], [size, size * 1.15, size * .7])
      return part(parent, ball, INK, [side * gap, y, z + size * .5], size * .52)
    })
  },

  // The perfect thief is a raccoon: nature already gave it the mask.
  raccoon({ see = 1 } = {}) {
    const root = group()
    const body = group(root)
    const tint = see < 1 ? color => glow('#8dffd8', { opacity: see, depthWrite: true }) : color => color

    const stripes = see < 1 ? tint() : keepPaint('stripes', () => new THREE.MeshStandardMaterial({
      roughness: .8,
      map: Stage.picture(4, 64, (g, w, h) => {
        for (let i = 0; i < 8; i++) {
          g.fillStyle = i % 2 ? '#fbf8ff' : DARK_FUR
          g.fillRect(0, i * h / 8, w, h / 8)
        }
      }),
    }))
    part(body, ball, stripes, [0, .27, 0], [.2, .21, .175])

    const legs = [-1, 1].map(side => {
      const leg = group(body, side * .09, .15, 0)
      part(leg, pill(.055, .07), tint(DARK_FUR), [0, -.06, 0])
      part(leg, ball, tint(DARK_FUR), [0, -.12, .03], [.06, .035, .09])
      return leg
    })
    const arms = [-1, 1].map(side => {
      const arm = group(body, side * .18, .36, .02)
      part(arm, pill(.045, .1), tint('#fbf8ff'), [side * .03, -.07, 0], 1, [0, 0, side * .35])
      part(arm, ball, tint(DARK_FUR), [side * .06, -.15, 0], .055)
      return arm
    })

    const head = group(body, 0, .6, 0)
    part(head, ball, tint(FUR), [0, 0, 0], [.27, .225, .23])
    part(head, ball, tint('#fbf8ff'), [0, -.075, .15], [.13, .085, .1])
    part(head, ball, tint(DARK_FUR), [0, -.035, .25], [.038, .028, .03])
    for (const side of [-1, 1]) {
      part(head, ball, tint(DARK_FUR), [side * .115, .035, .14], [.125, .082, .1], [0, 0, side * -.3])
      part(head, ball, tint(FUR), [side * .18, .19, -.02], [.085, .1, .05], [0, 0, side * -.4])
      part(head, ball, tint('#ffb3c4'), [side * .18, .19, .02], [.05, .065, .03], [0, 0, side * -.4])
    }
    const pupils = Art.eyes(head, .04, .215, .1, .055)

    // Happy eyes and a sad tear, shown when the mood asks.
    const smile = group(head)
    for (const side of [-1, 1]) {
      part(smile, ball, tint(DARK_FUR), [side * .1, .04, .218], [.075, .075, .05])
      part(smile, ring(.045, .014, Math.PI), '#ffffff', [side * .1, .025, .27])
    }
    const tear = part(head, ball, '#7df3ff', [.17, -.03, .2], [.025, .04, .025])

    const tail = []
    for (let i = 0, parent = body; i < 6; i++) {
      const link = group(parent, 0, i ? .085 : .17, i ? -.035 : -.15)
      part(link, ball, tint(i % 2 ? DARK_FUR : FUR), [0, 0, 0], .1 - Math.abs(i - 2) * .009)
      tail.push(link)
      parent = link
    }

    // What is being carried.
    const loot = group(root, 0, 1.06, 0)
    const pan = Art.pan(group(body, .27, .28, .1))
    pan.rotation.set(-.5, 0, -.5)
    pan.scale.setScalar(.8)
    loot.visible = pan.visible = false

    // `pace` is 0 standing to 1 at full speed; `stride` counts steps; `mood` is sneak, smug or sad.
    function move({ time, pace = 0, stride = 0, mood = 'sneak', lean = 0 }) {
      const swing = Math.sin(stride * Math.PI * 2) * pace
      legs[0].rotation.x = swing * .9
      legs[1].rotation.x = -swing * .9
      // Arms stretch forward to tiptoe, and go up to cheer.
      arms.forEach((arm, i) => {
        const side = i ? 1 : -1
        const cheer = mood === 'smug' ? 1 : 0
        arm.rotation.x = -pace * 1.1 + side * swing * .5 - cheer * 2.6
        arm.rotation.z = side * cheer * .5
      })
      body.rotation.x = pace * .18 + lean
      body.position.y = Math.sin(time * 2.4) * .006
      head.rotation.x = mood === 'sad' ? .3 : -pace * .12
      head.rotation.z = Math.sin(time * 1.3) * .04
      head.rotation.y = pace ? 0 : Math.sin(time * .9) * Math.max(0, Math.sin(time * .37)) * .5
      const glance = Math.sin(time * .9) * .02
      pupils.forEach((pupil, i) => { pupil.position.x = (i ? .1 : -.1) + glance * (1 - pace) })
      const wink = mood !== 'smug' && time % 3.4 < .12
      for (const pupil of pupils) pupil.visible = !wink
      smile.visible = mood === 'smug' || wink
      tear.visible = mood === 'sad'
      tear.position.y = -.02 - (time * .5 % 1) * .14
      tail.forEach((link, i) => {
        link.rotation.z = Math.sin(time * 3.2 - i * .7) * (.09 + pace * .1)
        link.rotation.x = i ? .16 - pace * .1 : -.5 - pace * .5
      })
    }
    move({ time: 0 })
    return { root, body, loot, pan, move }
  },

  guard(variant = 0) {
    const [skin, hair] = [['#f2b98c', '#6b3b1f'], ['#8d5636', '#22160f'], ['#ffd9b5', '#d9822b']][variant % 3]
    const root = group()
    const body = group(root)
    part(body, pill(.18, .12), '#2f6df0', [0, .32, 0], [1.08, 1, .88])
    part(body, drum(.198, .198, .05), INK, [0, .22, 0], [1, 1, .84])
    part(body, box(.07, .05, .03, .01), '#ffd23f', [0, .22, .17])
    part(body, ball, '#ffd23f', [-.09, .4, .145], [.035, .035, .015])

    const legs = [-1, 1].map(side => {
      const leg = group(body, side * .085, .17, 0)
      part(leg, pill(.06, .06), '#1d3f9e', [0, -.05, 0])
      part(leg, ball, INK, [0, -.135, .03], [.07, .04, .1])
      return leg
    })

    const head = group(body, 0, .66, 0)
    part(head, ball, skin, [0, 0, 0], [.2, .19, .185])
    part(head, ball, hair, [0, .015, -.03], [.205, .18, .18])
    part(head, ball, skin, [0, -.02, .19], .035)
    for (const side of [-1, 1]) part(head, ball, hair, [side * .055, -.07, .175], [.075, .032, .035], [0, 0, side * -.25])
    const pupils = Art.eyes(head, .04, .165, .075, .042)
    part(head, drum(.2, .205, .07), '#1d3f9e', [0, .13, 0])
    part(head, drum(.235, .19, .07), '#2450c4', [0, .19, 0])
    part(head, box(.3, .025, .14, .012), INK, [0, .1, .19], 1, [.18, 0, 0])
    part(head, ball, '#ffd23f', [0, .16, .205], [.04, .045, .02])

    const arms = [-1, 1].map(side => {
      const arm = group(body, side * .2, .43, 0)
      part(arm, pill(.05, .13), '#2f6df0', [side * .02, -.09, 0])
      part(arm, ball, skin, [side * .02, -.2, 0], .055)
      return arm
    })
    const torch = group(arms[1], .02, -.22, .02)
    part(torch, drum(.035, .03, .16, 16), '#4b4668', [0, -.03, 0])
    part(torch, drum(.06, .04, .06, 16), '#4b4668', [0, -.12, 0])
    part(torch, drum(.052, .052, .01, 16), glow('#fff3b8', { opacity: 1 }), [0, -.153, 0])

    const mark = Art.shoutMark()
    mark.position.y = 1.18
    root.add(mark)

    function move({ time, stride = 0, pace = 0, shocked = false }) {
      const swing = Math.sin(stride * Math.PI * 2) * pace
      legs[0].rotation.x = swing * .8
      legs[1].rotation.x = -swing * .8
      body.position.y = Math.abs(Math.sin(stride * Math.PI)) * .04 * pace + Math.sin(time * 2 + variant) * .004
      body.rotation.z = Math.sin(stride * Math.PI * 2) * .05 * pace
      arms[0].rotation.x = shocked ? -2.8 : -swing * .7
      arms[1].rotation.x = shocked ? -1.6 : -1.35
      head.rotation.y = shocked ? 0 : Math.sin(time * 1.1 + variant * 2) * .22
      for (const pupil of pupils) pupil.scale.setScalar(shocked ? .012 : .022)
      mark.visible = shocked
      mark.scale.setScalar(1 + Math.sin(time * 14) * .12)
    }
    move({ time: 0 })
    return { root, body, arms, move }
  },

  // The big "!" above a guard who has seen you.
  shoutMark() {
    const mark = group()
    part(mark, drum(.075, .04, .26, 16), '#ff3d5e', [0, .12, 0])
    part(mark, ball, '#ff3d5e', [0, -.08, 0], .055)
    return mark
  },

  camera() {
    const root = group()
    part(root, drum(.2, .24, .05), '#3b3560', [0, .025, 0])
    part(root, drum(.035, .045, .5, 16), '#3b3560', [0, .27, 0])
    const head = group(root, 0, .58, 0)
    part(head, box(.28, .22, .38, .07), '#f4f0ff')
    part(head, drum(.1, .11, .1), INK, [0, 0, .22], 1, [Math.PI / 2, 0, 0])
    part(head, ball, '#ff5470', [0, 0, .265], [.065, .065, .03])
    const light = part(head, ball, glow('#ff5470'), [.08, .13, .08], .03)
    function move({ time, awake }) {
      head.rotation.x = awake ? .16 : .7
      light.material.opacity = awake && Math.sin(time * 5) > 0 ? 1 : .25
    }
    return { root, move }
  },

  diamond(color) {
    const root = group()
    const gem = new THREE.MeshStandardMaterial({
      color, emissive: color, emissiveIntensity: .22, roughness: .1, metalness: .25, flatShading: true,
    })
    const pale = glow('#ffffff', { opacity: .55 })
    part(root, drum(.15, .25, .1, 6), gem, [0, .08, 0])
    part(root, drum(.25, .005, .27, 6), gem, [0, -.105, 0])
    part(root, drum(.15, .15, .01, 6), pale, [0, .135, 0])
    return root
  },

  pedestal(parent) {
    part(parent, box(.62, .1, .62, .03), '#8f2447', [0, .05, 0])
    part(parent, box(.46, .24, .46, .03), '#b8335a', [0, .2, 0])
    part(parent, box(.58, .08, .58, .03), '#e0486f', [0, .35, 0])
  },

  plant(parent) {
    part(parent, drum(.24, .17, .28), '#c9683c', [0, .14, 0])
    part(parent, drum(.27, .27, .07), '#e08150', [0, .28, 0])
    const leaves = group(parent, 0, .3, 0)
    for (const [x, y, z, size, color] of [
      [-.17, .16, .02, .19, '#2c8a4b'], [.17, .16, .02, .19, '#2c8a4b'], [0, .2, -.14, .22, '#2c8a4b'],
      [0, .4, 0, .22, '#37a85c'], [-.1, .2, .13, .16, '#4cc274'], [.12, .24, .12, .15, '#4cc274'],
    ]) part(leaves, ball, color, [x, y, z], size)
    const peek = group(leaves, 0, .24, .24)
    part(peek, box(.36, .14, .08, .04), DARK_FUR)
    Art.eyes(peek, 0, .035, .085, .05)
    return { leaves, peek }
  },

  key(parent) {
    const gold = paint('#ffd23f', { metalness: .35, roughness: .3 })
    part(parent, ring(.085, .032), gold, [0, .12, 0])
    part(parent, box(.055, .26, .055, .02), gold, [0, -.08, 0])
    part(parent, box(.1, .045, .05, .015), gold, [.05, -.18, 0])
    part(parent, box(.08, .045, .05, .015), gold, [.045, -.1, 0])
    return parent
  },

  pan(parent) {
    part(parent, drum(.2, .16, .07), '#4b4668', [0, .2, 0], 1, [Math.PI / 2, 0, 0])
    part(parent, drum(.165, .165, .01), '#211b38', [0, .2, .036], 1, [Math.PI / 2, 0, 0])
    part(parent, pill(.032, .24), '#c9683c', [0, -.12, 0])
    return parent
  },

  // The power button. Returns the part that goes down.
  button(parent) {
    part(parent, box(.66, .12, .66, .05), '#4b4668', [0, .06, 0])
    part(parent, ring(.2, .03), '#ffd23f', [0, .125, 0], 1, [Math.PI / 2, 0, 0])
    return part(parent, drum(.17, .19, .16), new THREE.MeshStandardMaterial({
      color: '#ff5470', emissive: '#ff5470', emissiveIntensity: .35, roughness: .4,
    }), [0, .18, 0])
  },

  // A doorway with a door in it, along x.
  door(parent) {
    for (const side of [-1, 1]) part(parent, box(.1, .78, .22, .02), '#a9602c', [side * .46, .39, 0])
    const leaf = group(parent)
    part(leaf, box(.82, .7, .12, .03), '#d98141', [0, .36, 0])
    for (const y of [.53, .2]) part(leaf, box(.6, .22, .14, .03), '#b9652c', [0, y, 0])
    part(leaf, box(.2, .18, .2, .03), paint('#ffd23f', { metalness: .3, roughness: .35 }), [0, .36, 0])
    part(leaf, ring(.065, .022, Math.PI), '#f4f0ff', [0, .45, .04])
    part(leaf, ball, INK, [0, .36, .1], [.025, .035, .01])
    return leaf
  },

  // Three beams between two posts, along x. Returns the beams.
  laser(parent) {
    for (const side of [-1, 1]) part(parent, box(.08, .62, .16, .02), '#4b4668', [side * .47, .31, 0])
    const beams = group(parent)
    for (const y of [.14, .32, .5]) {
      const beam = part(beams, drum(.016, .016, .94, 8), glow('#ffd9df'), [0, y, 0], 1, [0, 0, Math.PI / 2])
      const haze = part(beams, drum(.05, .05, .94, 8), glow('#ff3d5e', { blending: THREE.AdditiveBlending, opacity: .5 }), [0, y, 0], 1, [0, 0, Math.PI / 2])
      beam.castShadow = haze.castShadow = false
    }
    return beams
  },

  // A flat pool of torch light, one tile long: scale z to reach further.
  pool(color) {
    const near = .1
    const far = .44
    const edge = new Float32Array([-near, 0, 0, near, 0, 0, far, 0, 1, -far, 0, 1])
    const fade = new Float32Array([...rgba(color, .95), ...rgba(color, .95), ...rgba(color, .3), ...rgba(color, .3)])
    const shape = new THREE.BufferGeometry()
    shape.setAttribute('position', new THREE.BufferAttribute(edge, 3))
    shape.setAttribute('color', new THREE.BufferAttribute(fade, 4))
    shape.setIndex([0, 2, 1, 0, 3, 2])
    return new THREE.Mesh(shape, new THREE.MeshBasicMaterial({
      vertexColors: true, transparent: true, depthWrite: false, side: THREE.DoubleSide,
    }))
  },

  // Little framed pictures for the walls: a famous smile, a famous grid, a famous night, a can of soup.
  painting(index) {
    const look = keepPaint(`painting ${index % 4}`, () => new THREE.MeshStandardMaterial({
      roughness: .8,
      map: Stage.picture(96, 60, g => {
        g.scale(300, 300)
        g.translate(.16, .1)
        const fill = (color, x, y, w, h) => { g.fillStyle = color; g.fillRect(x, y, w, h) }
        const dot = (color, x, y, rx, ry = rx) => {
          g.fillStyle = color
          g.beginPath()
          g.ellipse(x, y, rx, ry, 0, 0, Math.PI * 2)
          g.fill()
        }
        if (index % 4 === 0) {
          fill('#7a8f4a', -.16, -.1, .32, .2)
          dot('#2a1a12', 0, -.005, .068, .08)
          dot('#f2d1a0', 0, .01, .045, .058)
          dot('#3b2a4a', 0, .11, .1, .05)
        } else if (index % 4 === 1) {
          fill('#f4f0ff', -.16, -.1, .32, .2)
          fill('#ff5470', -.16, -.1, .13, .11)
          fill('#2f6df0', .06, .02, .1, .08)
          fill('#ffd23f', .06, -.1, .1, .06)
          fill(INK, -.03, -.1, .02, .2)
          fill(INK, -.16, .01, .32, .02)
        } else if (index % 4 === 2) {
          fill('#2b3f8f', -.16, -.1, .32, .2)
          dot('#ffe27a', .08, -.04, .036)
          dot('#9fc4ff', -.06, 0, .055, .02)
          fill('#16224f', -.16, .05, .32, .05)
        } else {
          fill('#ffb86b', -.16, -.1, .32, .2)
          fill('#f4f0ff', -.05, -.05, .1, .12)
          fill('#d94a3a', -.05, -.01, .1, .05)
        }
      }),
    }))
    const root = group()
    part(root, box(.46, .32, .04, .015), paint('#ffd23f', { metalness: .3, roughness: .4 }))
    part(root, keepShape('canvas', () => new THREE.PlaneGeometry(.38, .24)), look, [0, 0, .023])
    return root
  },
}

const looks = new Map()
function keepPaint(name, make) {
  if (!looks.has(name)) looks.set(name, make())
  return looks.get(name)
}
const keepShape = keepPaint

function rgba(color, alpha) {
  const { r, g, b } = new THREE.Color(color)
  return [r, g, b, alpha]
}
