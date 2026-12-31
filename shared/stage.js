// The 3D stage every game stands on: a camera that keeps the board in view, sunlight with shadows,
// simple toy-like shapes, flying bits of colour, and words that float over the picture.
//
// It knows nothing about any game. A game builds things with `Stage.part`, creates a stage for its
// canvas with `Stage.create`, and calls `render` once a frame.

const Stage = (() => {
  const calm = matchMedia('(prefers-reduced-motion: reduce)').matches

  // --- Motion ---

  // Moves `value` towards `goal`. A higher `rate` arrives sooner, and any frame rate looks the same.
  const approach = (value, goal, rate, seconds) => value + (goal - value) * (1 - Math.exp(-rate * seconds))

  // The same for angles, going round the short way.
  function turn(angle, goal, rate, seconds) {
    const around = Math.PI * 2
    const gap = ((goal - angle) % around + around * 1.5) % around - Math.PI
    return angle + gap * (1 - Math.exp(-rate * seconds))
  }

  // A number on a spring: set `goal`, or push it with `speed`, and it wobbles into place.
  class Spring {
    constructor(value = 0, stiffness = 220, damping = 14) {
      Object.assign(this, { value, goal: value, speed: 0, stiffness, damping })
    }

    move(seconds) {
      // Small steps keep a stiff spring steady when a frame takes long.
      for (let left = Math.min(seconds, .05); left > 0; left -= .008) {
        const step = Math.min(left, .008)
        this.speed += ((this.goal - this.value) * this.stiffness - this.speed * this.damping) * step
        this.value += this.speed * step
      }
      return this.value
    }
  }

  // 0 to 1 with a little overshoot, for things that pop up.
  function popUp(part) {
    if (part <= 0) return 0
    if (part >= 1) return 1
    return 1 + 2.7 * (part - 1) ** 3 + 1.7 * (part - 1) ** 2
  }

  // --- Shapes and paint. Both are kept, so a hundred guards share one ball. ---

  const kept = new Map()

  function keep(key, make) {
    if (!kept.has(key)) kept.set(key, make())
    return kept.get(key)
  }

  const ball = keep('ball', () => new THREE.SphereGeometry(1, 28, 20))
  const box = (w, h, d, r = .03) => keep(`box ${w} ${h} ${d} ${r}`, () => new THREE.RoundedBoxGeometry(w, h, d, 3, r))
  const pill = (r, length) => keep(`pill ${r} ${length}`, () => new THREE.CapsuleGeometry(r, length, 6, 16))
  const drum = (top, bottom, h, sides = 32) =>
    keep(`drum ${top} ${bottom} ${h} ${sides}`, () => new THREE.CylinderGeometry(top, bottom, h, sides))
  const ring = (r, thick, arc = Math.PI * 2) =>
    keep(`ring ${r} ${thick} ${arc}`, () => new THREE.TorusGeometry(r, thick, 12, 36, arc))
  // A round line through points, for mouths and wires.
  const line = (points, thick) => new THREE.TubeGeometry(
    new THREE.CatmullRomCurve3(points.map((point) => new THREE.Vector3(...point))), 24, thick, 8)

  const paint = (color, options = {}) => keep(`paint ${color} ${JSON.stringify(options)}`,
    () => new THREE.MeshStandardMaterial({ color, roughness: .62, ...options }))
  // Paint that shines by itself and casts no shade.
  const glow = (color, options = {}) => new THREE.MeshBasicMaterial({ color, transparent: true, depthWrite: false, ...options })

  // Adds a shape to `parent`. `look` is a colour or a material.
  function part(parent, shape, look, [x, y, z] = [0, 0, 0], scale = 1, [tilt, yaw, roll] = [0, 0, 0]) {
    const mesh = new THREE.Mesh(shape, typeof look === 'string' ? paint(look) : look)
    mesh.position.set(x, y, z)
    mesh.rotation.set(tilt, yaw, roll)
    if (Array.isArray(scale)) mesh.scale.set(...scale)
    else mesh.scale.setScalar(scale)
    mesh.castShadow = mesh.receiveShadow = !mesh.material.transparent
    parent.add(mesh)
    return mesh
  }

  function group(parent, x = 0, y = 0, z = 0) {
    const made = new THREE.Group()
    made.position.set(x, y, z)
    parent?.add(made)
    return made
  }

  // A picture drawn with the ordinary canvas commands, as a texture.
  function picture(width, height, draw) {
    const canvas = document.createElement('canvas')
    canvas.width = width
    canvas.height = height
    draw(canvas.getContext('2d'), width, height)
    const texture = new THREE.CanvasTexture(canvas)
    texture.colorSpace = THREE.SRGBColorSpace
    texture.anisotropy = 4
    return texture
  }

  // --- The stage ---

  const BITS = 260

  function makeRenderer(canvas) {
    try {
      return new THREE.WebGLRenderer({ canvas, antialias: true, alpha: true, powerPreference: 'high-performance' })
    } catch (error) {
      const note = document.createElement('p')
      note.className = 'no-3d'
      note.textContent = 'This game needs 3D graphics (WebGL), and this browser has them turned off.'
      note.style.cssText = 'position:fixed;inset:auto 16px 45%;text-align:center;font-size:20px'
      document.body.append(note)
      throw error
    }
  }

  // `pitch` is how far down the camera looks and `lens` how wide it sees, both in degrees. A tall
  // screen gets `tallPitch`, which spends its height on the board. The canvas may be larger than
  // `area`, the element the board has to stay inside; the picture then runs on past its edges.
  // The board takes up `fill` of the area.
  function create(canvas, { area = canvas, pitch: widePitch = 51, tallPitch = 63, lens = 26, fill = .96, sun: [sunX, sunY, sunZ] = [-5, 11, 5] } = {}) {
    const renderer = makeRenderer(canvas)
    renderer.shadowMap.enabled = true
    renderer.shadowMap.type = THREE.PCFShadowMap
    const scene = new THREE.Scene()
    const camera = new THREE.PerspectiveCamera(lens, 1, .5, 400)
    const sky = new THREE.HemisphereLight('#ffffff', '#8d7fc4', 1.75)
    const sun = new THREE.DirectionalLight('#fff4dc', 2.3)
    sun.castShadow = true
    sun.shadow.mapSize.setScalar(matchMedia('(pointer: coarse)').matches ? 1024 : 2048)
    sun.shadow.radius = 3
    sun.shadow.normalBias = .02
    scene.add(sky, sun, sun.target)

    // What the camera should do. `render` moves the real camera there smoothly.
    const rig = { yaw: 0, pitch: 0, zoom: 1, focus: null, pull: 0, rate: 5 }
    const now = { yaw: 0, pitch: 0, zoom: 1, focus: new THREE.Vector3(), pull: 0 }
    const home = { target: new THREE.Vector3(), distance: 20 }
    let pitch = widePitch
    let corners = []
    let shake = 0
    let clock = 0

    const away = new THREE.Vector3()
    function placeCamera(target, distance, yaw, tilt) {
      const down = pitch * Math.PI / 180 + tilt
      away.set(Math.sin(yaw) * Math.cos(down), Math.sin(down), Math.cos(yaw) * Math.cos(down))
      camera.position.copy(target).addScaledVector(away, distance)
      camera.lookAt(target)
      camera.updateMatrixWorld()
    }

    // Finds the closest camera position that shows every corner.
    const spot = new THREE.Vector3()
    const side = new THREE.Vector3()
    const up = new THREE.Vector3()
    function fit() {
      if (!corners.length) return
      const { target } = home
      const inside = area.getBoundingClientRect()
      const whole = canvas.getBoundingClientRect()
      if (!inside.width || !inside.height) return
      camera.clearViewOffset()
      camera.aspect = inside.width / inside.height
      camera.updateProjectionMatrix()
      pitch = camera.aspect < 1 ? tallPitch : widePitch
      target.set(0, 0, 0)
      for (const corner of corners) target.addScaledVector(corner, 1 / corners.length)
      home.distance = 30
      for (let round = 0; round < 14; round++) {
        placeCamera(target, home.distance, 0, 0)
        let [left, right, low, high] = [9, -9, 9, -9]
        for (const corner of corners) {
          spot.copy(corner).project(camera)
          left = Math.min(left, spot.x)
          right = Math.max(right, spot.x)
          low = Math.min(low, spot.y)
          high = Math.max(high, spot.y)
        }
        const half = Math.tan(lens * Math.PI / 360) * home.distance
        side.setFromMatrixColumn(camera.matrixWorld, 0)
        up.setFromMatrixColumn(camera.matrixWorld, 1)
        target.addScaledVector(side, (left + right) / 2 * half * camera.aspect)
        target.addScaledVector(up, (low + high) / 2 * half)
        home.distance *= Math.max(right - left, high - low) / (2 * fill)
      }
      // The area is the middle of the view; the rest of the canvas shows what lies around it.
      camera.setViewOffset(inside.width, inside.height, whole.left - inside.left, whole.top - inside.top, whole.width, whole.height)
    }

    // Keeps the box from `low` to `high` in view and lights it.
    function frame(low, high) {
      corners = []
      for (const x of [low[0], high[0]]) {
        for (const y of [low[1], high[1]]) {
          for (const z of [low[2], high[2]]) corners.push(new THREE.Vector3(x, y, z))
        }
      }
      const middle = [0, 1, 2].map((i) => (low[i] + high[i]) / 2)
      const reach = Math.hypot(high[0] - low[0], high[2] - low[2]) / 2 + 1
      sun.target.position.set(...middle)
      sun.position.set(middle[0] + sunX, middle[1] + sunY, middle[2] + sunZ)
      Object.assign(sun.shadow.camera, { left: -reach, right: reach, top: reach, bottom: -reach, near: .5, far: 40 })
      sun.shadow.camera.updateProjectionMatrix()
      fit()
    }

    let sharpness = Math.min(devicePixelRatio || 1, 2)
    function resize() {
      const width = canvas.clientWidth
      const height = canvas.clientHeight
      if (!width || !height) return
      renderer.setPixelRatio(sharpness)
      renderer.setSize(width, height, false)
      fit()
    }
    const watch = new ResizeObserver(resize)
    watch.observe(canvas)
    if (area !== canvas) watch.observe(area)

    // A device that cannot keep up gets a softer picture rather than a slow one.
    let slow = 0
    function watchSpeed(seconds) {
      if (seconds > .2) return
      slow = approach(slow, seconds > .024 ? 1 : 0, 1.2, seconds)
      if (slow < .8 || sharpness <= 1) return
      sharpness = Math.max(1, sharpness - .5)
      slow = 0
      resize()
    }

    // --- Flying bits ---

    const bits = []
    const cloud = new THREE.InstancedMesh(new THREE.PlaneGeometry(1, 1), new THREE.MeshBasicMaterial({ side: THREE.DoubleSide }), BITS)
    cloud.frustumCulled = false
    cloud.count = 0
    scene.add(cloud)
    const puppet = new THREE.Object3D()
    const ink = new THREE.Color()

    function throwBit(bit) {
      if (bits.length >= BITS) bits.shift()
      bits.push({ turnX: Math.random() * 6, turnY: Math.random() * 6, spin: 4 + Math.random() * 8, drag: 0, age: 0, ...bit })
    }

    // Bits fly out of a point in every direction.
    function burst([x, y, z], colors, count = 24, force = 3) {
      for (let i = 0; i < (calm ? count / 4 : count); i++) {
        const angle = Math.random() * Math.PI * 2
        const speed = force * (.3 + Math.random() * .7)
        throwBit({
          x, y, z,
          vx: Math.cos(angle) * speed, vy: speed * (.6 + Math.random()), vz: Math.sin(angle) * speed,
          weight: 9, life: .5 + Math.random() * .7, size: .07 + Math.random() * .08, color: colors[i % colors.length],
        })
      }
    }

    // Paper falls over the whole width of the board.
    function confetti([x, y, z], [wide, deep], colors, count = 160) {
      if (calm) return
      for (let i = 0; i < count; i++) {
        throwBit({
          x: x + (Math.random() - .5) * wide, y: y + Math.random() * 5, z: z + (Math.random() - .5) * deep,
          vx: Math.random() - .5, vy: 0, vz: Math.random() - .5,
          weight: 5, drag: 2.6, life: 3 + Math.random() * 1.5, size: .12 + Math.random() * .08, color: colors[i % colors.length],
        })
      }
    }

    function moveBits(seconds) {
      for (let i = bits.length - 1; i >= 0; i--) if ((bits[i].age += seconds) > bits[i].life) bits.splice(i, 1)
      bits.forEach((bit, i) => {
        bit.vy -= (bit.weight + bit.drag * bit.vy) * seconds
        bit.x += bit.vx * seconds
        bit.y += bit.vy * seconds
        bit.z += bit.vz * seconds
        puppet.position.set(bit.x, bit.y, bit.z)
        puppet.rotation.set(bit.turnX + bit.age * bit.spin, bit.turnY + bit.age * bit.spin * .7, 0)
        puppet.scale.setScalar(bit.size * Math.min(1, (bit.life - bit.age) * 4))
        puppet.updateMatrix()
        cloud.setMatrixAt(i, puppet.matrix)
        cloud.setColorAt(i, ink.set(bit.color))
      })
      cloud.count = bits.length
      cloud.instanceMatrix.needsUpdate = true
      if (cloud.instanceColor) cloud.instanceColor.needsUpdate = true
    }

    // --- Words over the picture ---

    const layer = document.createElement('div')
    layer.className = 'labels'
    layer.setAttribute('aria-hidden', 'true')
    canvas.after(layer)
    let labels = []

    // Page position of a point in the scene.
    function locate(point) {
      const area = canvas.getBoundingClientRect()
      spot.copy(point).project(camera)
      return { x: area.left + (spot.x + 1) / 2 * area.width, y: area.top + (1 - spot.y) / 2 * area.height }
    }

    // Shows `text` over a point. `where` gives the point each frame, so words can follow someone.
    function label(text, kind, where, life = Infinity) {
      const element = document.createElement('div')
      element.className = `label ${kind}`
      const words = document.createElement('span')
      words.textContent = text
      element.append(words)
      layer.append(element)
      const made = { element, words, where, ends: clock + life, remove() { this.ends = 0 } }
      labels.push(made)
      return made
    }

    function moveLabels() {
      labels = labels.filter((made) => {
        if (made.ends > clock) return true
        made.element.remove()
        return false
      })
      for (const { element, where, ends } of labels) {
        const { x, y } = locate(where())
        const half = element.offsetWidth / 2
        const left = Math.max(half + 4, Math.min(innerWidth - half - 4, x))
        element.style.setProperty('--tail', `${x - left}px`)
        element.style.transform = `translate(${left - half}px, ${y - element.offsetHeight}px)`
        element.classList.toggle('going', ends - clock < .25)
      }
    }

    // --- Every frame ---

    let seen = ''
    function render(seconds) {
      clock += seconds
      // The area can move without changing size, when something above it grows.
      const { left, top } = area.getBoundingClientRect()
      if (seen !== (seen = `${left} ${top}`)) fit()
      for (const name of ['yaw', 'pitch', 'zoom', 'pull']) now[name] = approach(now[name], rig[name], rig.rate, seconds)
      if (rig.focus) {
        // Start from the new point when nothing was in focus before.
        if (now.pull < .02) now.focus.copy(rig.focus)
        now.focus.lerp(rig.focus, 1 - Math.exp(-rig.rate * seconds))
      }
      shake *= Math.exp(-seconds * 8)
      placeCamera(spot.copy(home.target).lerp(now.focus, now.pull).clone(), home.distance / now.zoom, now.yaw, now.pitch)
      if (shake > .002) {
        camera.position.x += Math.sin(clock * 71) * shake
        camera.position.y += Math.cos(clock * 83) * shake
      }
      moveBits(seconds)
      renderer.render(scene, camera)
      moveLabels()
      watchSpeed(seconds)
    }

    // Draws one thing by itself into a small canvas, using the same renderer.
    function portrait(thing, target, { height = 1, middle = height / 2 } = {}) {
      const size = target.width
      const studio = new THREE.Scene()
      const fill = new THREE.HemisphereLight('#ffffff', '#b7a8e8', 2.2)
      const lamp = new THREE.DirectionalLight('#ffffff', 2)
      lamp.position.set(-2, 3, 4)
      studio.add(fill, lamp, thing)
      const eye = new THREE.PerspectiveCamera(20, 1, .1, 50)
      eye.position.set(0, middle + height * .35, height * 3.2)
      eye.lookAt(0, middle, 0)
      const ratio = renderer.getPixelRatio()
      renderer.setPixelRatio(1)
      renderer.setSize(size, size, false)
      renderer.render(studio, eye)
      const g = target.getContext('2d')
      g.clearRect(0, 0, size, size)
      g.drawImage(canvas, 0, 0, size, size)
      renderer.setPixelRatio(ratio)
      renderer.setSize(canvas.clientWidth, canvas.clientHeight, false)
    }

    resize()
    return {
      renderer, scene, camera, sun, sky, rig, frame, render, locate, label, burst, confetti, portrait,
      clear() {
        for (const made of labels) made.remove()
        bits.length = 0
      },
      shake(amount) { if (!calm) shake = Math.max(shake, amount) },
      jumpTo(pose) { Object.assign(now, pose) },
    }
  }

  return {
    calm, approach, turn, Spring, popUp,
    ball, box, pill, drum, ring, line, paint, glow, part, group, picture, create,
  }
})()
