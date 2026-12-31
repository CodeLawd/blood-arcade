// Builds single things: a robber, the duck, a door. One unit is one tile, the feet stand at the
// origin, and everybody faces the camera (+z) until something turns them.

const INK = '#1f1730'
const SELF_COLOURS = ['#ff9f1c', '#17b8a6', '#a05cf0', '#f472b6']
const DOORS = {
  a: { bit: 1, colour: '#e63946', dark: '#a11f2c', shape: 'circle' },
  b: { bit: 2, colour: '#2f7df6', dark: '#1a4fae', shape: 'triangle' },
  c: { bit: 4, colour: '#8a5cf6', dark: '#5a34b8', shape: 'square' },
}
const LOOK = { 0: [0, 0], 1: [0, -1], 2: [1, 0], 3: [0, 1], 4: [-1, 0] }
const { part, group, ball, box, pill, drum, ring, glow, paint } = Stage

const stripes = Stage.picture(4, 96, (g, w, h) => {
  for (let i = 0; i < 9; i++) {
    g.fillStyle = i % 2 ? INK : '#fffaf0'
    g.fillRect(0, i * h / 9, w, h / 9)
  }
})
const SHIRT = new THREE.MeshStandardMaterial({ map: stripes, roughness: .85 })
const SOOT = paint('#544a5c', { roughness: 1 })

// A robber in a woolly hat. `move` poses it for one frame.
function makeSelf(colour) {
  const root = group()
  const body = group(root)
  const torso = part(body, ball, SHIRT, [0, .26, 0], [.215, .23, .19])
  const legs = [-1, 1].map((side) => {
    const leg = group(body, side * .09, .14, 0)
    part(leg, pill(.06, .05), INK, [0, -.04, 0])
    part(leg, ball, INK, [0, -.105, .03], [.075, .04, .105])
    return leg
  })
  const arms = [-1, 1].map((side) => {
    const arm = group(body, side * .2, .36, 0)
    part(arm, pill(.048, .1), '#fffaf0', [side * .03, -.07, 0], 1, [0, 0, side * .3])
    part(arm, ball, INK, [side * .055, -.15, 0], .058)
    return arm
  })

  const head = group(body, 0, .58, 0)
  const face = part(head, ball, '#f3c49b', [0, 0, 0], [.235, .215, .215])
  part(head, drum(.238, .238, .13), INK, [0, .025, 0], [1, 1, .925])
  part(head, ball, '#e9a77c', [0, -.05, .21], [.038, .034, .034])
  const smile = part(head, ring(.055, .012, Math.PI), INK, [0, -.095, .185], 1, [.35, 0, Math.PI])
  const eyes = [-1, 1].map((side) => {
    const eye = group(head, side * .09, .03, .19)
    part(eye, ball, '#ffffff', [0, 0, 0], [.062, .066, .05])
    return { eye, pupil: part(eye, ball, INK, [0, 0, .038], .031) }
  })

  const hat = group(head, 0, .1, 0)
  const wool = paint(colour, { roughness: .95 })
  part(hat, ball, wool, [0, .03, -.01], [.235, .17, .225])
  part(hat, ring(.215, .04), paint(colour, { roughness: 1 }), [0, .02, 0], [1, .94, 1.15], [Math.PI / 2, 0, 0])
  const bobble = part(hat, ball, '#fffaf0', [0, .22, -.01], .07)

  // What is left of the hat after the laser.
  const hair = group(head, 0, .18, 0)
  for (let i = -3; i <= 3; i++) part(hair, pill(.014, .13), INK, [i * .06, .06, Math.abs(i) * -.01], 1, [0, 0, -i * .22])

  // `pace` is 0 standing to 1 walking, `stride` counts steps, `carry` holds the arms up.
  function move({ time, pace = 0, stride = 0, zapped = false, blink = false, carry = false, cheer = false }) {
    const swing = Math.sin(stride * Math.PI * 2) * pace
    legs[0].rotation.x = swing
    legs[1].rotation.x = -swing
    arms.forEach((arm, i) => {
      const side = i ? 1 : -1
      const up = carry || cheer
      arm.rotation.x = up ? 0 : side * swing * .9
      arm.rotation.z = up ? side * (2.6 + (cheer ? Math.sin(time * 12 + i) * .2 : 0)) : side * .1
    })
    body.rotation.x = pace * .14
    body.scale.y = 1 + Math.sin(time * 2.4) * .012
    head.rotation.z = Math.sin(time * 1.3) * .035 + swing * .06
    head.rotation.y = pace ? 0 : Math.sin(time * .8) * Math.max(0, Math.sin(time * .31)) * .5
    bobble.position.x = -swing * .04
    for (const { eye, pupil } of eyes) {
      eye.scale.y = blink ? .12 : zapped ? 1.15 : 1
      pupil.scale.setScalar(zapped ? .016 : .031)
    }
    hat.visible = !zapped
    hair.visible = zapped
    smile.visible = !zapped
    torso.material = zapped ? SOOT : SHIRT
    face.material = zapped ? SOOT : paint('#f3c49b')
  }
  move({ time: 0 })
  return { root, body, move }
}

// The loot: a golden duck.
function makeDuck() {
  const root = group()
  const gold = paint('#ffc21a', { roughness: .28, metalness: .3, emissive: '#7a4a00', emissiveIntensity: .35 })
  part(root, ball, gold, [0, .14, 0], [.17, .14, .22])
  part(root, ball, gold, [0, .2, -.2], [.07, .06, .1], [-.6, 0, 0])
  part(root, ball, gold, [0, .33, .11], [.125, .12, .125])
  part(root, ball, '#f4701f', [0, .305, .245], [.065, .026, .07])
  for (const side of [-1, 1]) {
    part(root, ball, gold, [side * .15, .16, -.02], [.05, .085, .14], [.25, 0, 0])
    part(root, ball, INK, [side * .065, .36, .205], [.02, .026, .016])
  }
  return root
}

// The mark that pairs a button with its door, for anyone who cannot rely on colour. Lies flat.
function makeMark(shape, size) {
  const sides = { circle: 32, triangle: 3, square: 4 }[shape]
  const mark = new THREE.Mesh(new THREE.CircleGeometry(size, sides, { circle: 0, triangle: Math.PI / 2, square: Math.PI / 4 }[shape]),
    glow('#ffffff', { opacity: .95 }))
  mark.rotation.x = -Math.PI / 2
  return mark
}

// Returns the part that sinks when somebody stands on it.
function makeButton(parent, door) {
  part(parent, drum(.37, .4, .05), door.dark, [0, .025, 0])
  const cap = group(parent, 0, .1, 0)
  part(cap, drum(.29, .32, .12), new THREE.MeshStandardMaterial({
    color: door.colour, emissive: door.colour, emissiveIntensity: .15, roughness: .4,
  }))
  const mark = makeMark(door.shape, door.shape === 'circle' ? .11 : .14)
  mark.position.y = .066
  cap.add(mark)
  return cap
}

// Returns the slab that slides into the floor. It stands along x.
function makeDoor(parent, door) {
  part(parent, box(1, .03, .44, .01), INK, [0, .012, 0])
  const slab = group(parent)
  part(slab, box(.98, .74, .3, .05), door.colour, [0, .37, 0])
  part(slab, box(.99, .08, .32, .03), door.dark, [0, .08, 0])
  part(slab, box(.99, .08, .32, .03), door.dark, [0, .68, 0])
  const front = makeMark(door.shape, .17)
  front.rotation.x = 0
  front.position.set(0, .37, .156)
  slab.add(front)
  return slab
}

function makeChute(parent, isIn) {
  part(parent, ring(.34, .06), paint('#f2b90f', { metalness: .3, roughness: .4 }), [0, .03, 0], 1, [Math.PI / 2, 0, 0])
  part(parent, drum(.33, .33, .02), INK, [0, .008, 0])
  return [0, 1].map((i) => {
    const arrow = group(parent, 0, .03, -.09 + i * .16)
    const lean = isIn ? 1 : -1
    for (const side of [-1, 1]) {
      part(arrow, box(.17, .015, .045, .007), glow('#f2b90f'), [side * .055, 0, 0], 1, [0, side * lean * .7, 0])
    }
    return arrow
  })
}

function makeExit(parent) {
  part(parent, box(.92, .05, .92, .02), '#1f9d61', [0, .015, 0])
  const sign = new THREE.MeshBasicMaterial({
    transparent: true,
    map: Stage.picture(256, 256, (g) => {
      g.fillStyle = '#5fe39f'
      g.beginPath()
      g.roundRect(14, 14, 228, 228, 30)
      g.fill()
      g.fillStyle = '#0d5a35'
      g.font = '900 92px "Arial Rounded MT Bold", ui-rounded, system-ui, sans-serif'
      g.textAlign = 'center'
      g.textBaseline = 'middle'
      g.fillText('EXIT', 128, 132)
    }),
  })
  const plate = part(parent, new THREE.PlaneGeometry(.9, .9), sign, [0, .045, 0], 1, [-Math.PI / 2, 0, 0])
  return plate
}

// A red eye in the wall that fires along +z.
function makeLaser(parent) {
  part(parent, box(.5, .4, .16, .06), '#cfd3e1', [0, .3, .5])
  part(parent, drum(.13, .15, .1), INK, [0, .3, .58], 1, [Math.PI / 2, 0, 0])
  part(parent, ball, new THREE.MeshStandardMaterial({ color: '#ff2d4b', emissive: '#ff2d4b', emissiveIntensity: .8 }), [0, .3, .62], [.09, .09, .05])
}

// The beam, one tile long along +z. Scale z to reach further.
function makeBeam() {
  const root = group()
  for (const [thick, colour, opacity] of [[.13, '#ff2d4b', .22], [.06, '#ff2d4b', .75], [.022, '#ffffff', 1]]) {
    part(root, drum(thick, thick, 1, 12), glow(colour, { opacity }), [0, 0, .5], 1, [Math.PI / 2, 0, 0])
  }
  return root
}

// The museum only hangs pictures of you.
function makePortrait(colour) {
  const root = group()
  part(root, box(.38, .36, .04, .015), paint('#d9a441', { metalness: .3, roughness: .4 }))
  const look = new THREE.MeshStandardMaterial({
    roughness: .8,
    map: Stage.picture(96, 90, (g) => {
      const dot = (x, y, rx, ry, fill) => {
        g.beginPath()
        g.ellipse(x, y, rx, ry, 0, 0, Math.PI * 2)
        g.fillStyle = fill
        g.fill()
      }
      g.fillStyle = '#9fd8cf'
      g.fillRect(0, 0, 96, 90)
      dot(48, 96, 32, 28, INK)
      dot(48, 52, 22, 24, '#f3c49b')
      g.fillStyle = INK
      g.fillRect(26, 44, 44, 13)
      dot(40, 50, 4, 5, '#fff')
      dot(57, 50, 4, 5, '#fff')
      dot(48, 33, 24, 13, colour)
      dot(48, 18, 6, 6, '#fffaf0')
    }),
  })
  part(root, new THREE.PlaneGeometry(.31, .29), look, [0, 0, .023])
  return root
}

function makeArrow(colour) {
  const root = group()
  part(root, drum(.0, .17, .22, 24), glow(colour, { opacity: 1, depthTest: false }), [0, .11, 0], 1, [Math.PI, 0, 0])
  part(root, drum(.06, .06, .2, 16), glow(colour, { opacity: 1, depthTest: false }), [0, .31, 0])
  for (const mesh of root.children) mesh.renderOrder = 5
  return root
}
