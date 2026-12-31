// Smirk's face and voice. What it says is chosen from facts the Blood search worked out; the
// lines about certain wins and losses are only used when the search proved them.

const moves = n => (n === 1 ? '1 move' : `${n} moves`)

const LINES = {
  youStart: ['Your move. Tap a column.'],
  robotStarts: ['Me first. Watch and learn.', 'I will start. You will regret it.'],
  thinking: ['Hmm.', 'Let me see.', 'Interesting choice.', 'One moment.', 'Oh, that old trick.'],
  sawThreat: ['Whoa! Three of them?', 'Hey! Where did those come from?', 'Nope. Nope. Nope.'],
  blocked: ['Ugh. You saw that.', 'Fine. Block it. See if I care.', 'You were not meant to notice.'],
  missedWin: ['You had four right there. RIGHT THERE.', 'You could have won just now. I will treasure this.'],
  gift: ['Oh, you should not have.', 'Is it my birthday?'],
  myThreat: ['Look closely. Closer.', 'Three down. One to go.', 'I would block that.'],
  goodMove: ['That was a good move. I hate it.', 'Who taught you that?', 'OK. That one hurt.'],
  badMove: ['Thank you for that.', 'Bold. Wrong, but bold.', 'I was hoping you would do that.'],
  calm: ['Your turn.', 'Go on, then.', 'I have all day.', 'Take your time. It will not help.', 'I like my side of the board.'],
  undo: ['Undo? I saw everything.', 'Pretending that never happened.', 'Time travel. Classy.'],
  full: ['That column is full.', 'No room in there.'],
  provenDraw: ['I checked every ending. The best you get is a draw.'],
  win: n => [`I win in ${moves(n)}. Nothing you can do.`],
  winNext: ['I win next move. Nothing you can do.'],
  loss: n => [`You can win this in ${moves(n)}. I said nothing.`, `You have a forced win. ${moves(n)}. Please do not see it.`],
  hint: col => [`Fine. Column ${col}. I never said that.`, `Column ${col}. How embarrassing for you.`],
  hintWin: col => [`Column ${col} wins. I hate this job.`],
  hintLost: col => [`Nothing saves you. Column ${col} hurts least.`],
  streak: n => [`That is ${n} in a row. I need a moment.`, `${n} wins in a row? Who ARE you?`],
  ended: n => [`There goes your run of ${n}. Delicious.`],
  youWon: n => [`You beat me in ${moves(n)}!`],
  robotWon: n => [`Got you in ${moves(n)}. Ha ha ha!`, `Four in a row in ${moves(n)}. Too easy.`],
  draw: ['A draw. We both lose.'],
  replay: ['Watch how this one went.'],
  replayYouWon: n => [`They beat me in ${moves(n)}. Can you?`],
  replayRobotWon: n => [`I crushed them in ${moves(n)}. You next?`],
  replayDraw: ['Nobody won that. Your turn?'],
  broken: ['My brain fell out. Tap New game.'],
}

/** A line on the face through points in the plane of the face. */
const onFace = (points, thick = 0.042) => line(points.map(([x, y]) => [x, y, 0.57 - Math.abs(x) * 0.05]), thick)

/** Which mouth goes with which mood. */
const MOUTHS = {
  smug: [[-0.3, -0.33], [0.02, -0.38], [0.34, -0.2]],
  think: [[-0.18, -0.35], [0, -0.35], [0.17, -0.33]],
  nervous: [[-0.36, -0.36], [-0.24, -0.28], [-0.12, -0.39], [0, -0.28], [0.12, -0.39], [0.24, -0.28], [0.34, -0.36]],
  dead: [[-0.32, -0.42], [0, -0.28], [0.32, -0.42]],
}

/** How far the lids close, how they slant, and where the arms go, by mood. */
const POSES = {
  smug: { lid: 0.42, slant: 0.16, arms: 0.1 },
  think: { lid: 0.3, slant: -0.1, arms: 0.25 },
  shock: { lid: 0, slant: 0, arms: 1.9 },
  nervous: { lid: 0, slant: -0.25, arms: 0.5 },
  laugh: { lid: 0.26, slant: 0.3, arms: 2.3 },
  dead: { lid: 0, slant: 0, arms: -0.15 },
}

const robot = {
  stage: document.getElementById('stage'),
  bubble: document.getElementById('bubble'),
  line: document.getElementById('line'),
  lastSaid: '',
  mood: 'smug',
  col: 3, // the column its head is above
  look: { x: 0, y: -0.02 },
  clock: 0,

  /** Builds the head and arms on top of the board. Call after `board.start`. */
  start() {
    const { scene } = board.stage
    const cream = '#f3f6df'
    const dark = '#0f4a3a'
    this.head = group(scene, 3.5, 6.9, 0)
    this.spring = part(this.head, line(Array.from({ length: 49 }, (_, i) => [Math.cos(i * 0.9) * 0.2, i / 48, Math.sin(i * 0.9) * 0.2]), 0.035), dark, [0, -0.8, 0])
    part(this.head, drum(0.34, 0.42, 0.3), dark, [0, -0.72, 0])
    const skull = this.skull = group(this.head)
    part(skull, box(1.82, 1.32, 1.05, 0.36), '#1f7a61')
    part(skull, box(1.5, 1, 0.1, 0.05), '#238a6d', [0, 0, 0.5])
    for (const side of [-1, 1]) {
      part(skull, drum(0.22, 0.22, 0.2), dark, [side * 0.98, 0, 0], 1, [0, 0, Math.PI / 2])
      part(skull, drum(0.12, 0.12, 0.26), '#cfeeb4', [side * 0.98, 0, 0], 1, [0, 0, Math.PI / 2])
    }
    this.wire = group(skull, 0, 0.64, 0)
    part(this.wire, drum(0.035, 0.05, 0.3, 12), dark, [0, 0.12, 0])
    this.bulb = part(this.wire, ball, new THREE.MeshStandardMaterial({ color: cream, emissive: '#ff5640', emissiveIntensity: 0 }), [0, 0.32, 0], 0.11)

    const cap = new THREE.SphereGeometry(1, 28, 14, 0, Math.PI * 2, 0, Math.PI / 2)
    this.eyes = [-1, 1].map(side => {
      const eye = group(skull, side * 0.36, 0.14, 0.5)
      part(eye, ball, cream, [0, 0, 0], [0.28, 0.28, 0.16])
      const pupil = part(eye, ball, '#0a3429', [0, 0, 0.12], [0.12, 0.12, 0.07])
      const shine = part(eye, ball, glow('#ffffff', { opacity: 1 }), [0.05, 0.06, 0.2], 0.03)
      const lid = group(eye)
      part(lid, cap, '#238a6d', [0, 0, 0], [0.3, 0.3, 0.2])
      const cross = group(eye, 0, 0, 0.17)
      for (const lean of [-1, 1]) part(cross, box(0.4, 0.08, 0.05, 0.02), dark, [0, 0, 0], 1, [0, 0, lean * Math.PI / 4])
      return { side, eye, pupil, shine, lid, cross, x: 0, y: 0 }
    })

    this.mouths = {}
    for (const mood in MOUTHS) this.mouths[mood] = part(skull, onFace(MOUTHS[mood]), cream)
    this.mouths.shock = part(skull, ball, '#0a3429', [0, -0.36, 0.52], [0.15, 0.17, 0.08])
    const grin = new THREE.Shape()
    grin.moveTo(-0.42, 0)
    grin.lineTo(0.42, 0)
    grin.bezierCurveTo(0.4, -0.42, -0.4, -0.42, -0.42, 0)
    this.mouths.laugh = group(skull, 0, -0.2, 0.555)
    part(this.mouths.laugh, new THREE.ShapeGeometry(grin, 20), new THREE.MeshBasicMaterial({ color: '#0a3429' }))
    part(this.mouths.laugh, box(0.7, 0.08, 0.03, 0.01), cream, [0, -0.045, 0.01])
    part(this.mouths.laugh, ball, '#ff5640', [0.02, -0.25, 0], [0.18, 0.06, 0.02])
    this.sweat = part(skull, ball, '#a9e4ff', [0.78, 0.3, 0.5], [0.07, 0.11, 0.05])

    this.arms = [-1, 1].map(side => {
      const arm = group(scene, side < 0 ? -0.2 : 7.2, 3.6, -0.1)
      part(arm, ball, dark, [0, 0, 0], 0.24)
      part(arm, pill(0.12, 0.85), dark, [side * 0.2, -0.6, 0], 1, [0, 0, side * 0.3])
      const hand = group(arm, side * 0.42, -1.25, 0)
      part(hand, ball, '#1f7a61', [0, 0, 0], 0.23)
      for (const lean of [-0.5, 0.5]) part(hand, pill(0.07, 0.14), '#1f7a61', [lean * 0.28, -0.22, 0], 1, [0, 0, lean * 0.6])
      return { arm, side, swing: new Stage.Spring(0.1, 90, 9) }
    })
    this.at = { x: 3.5, dip: new Stage.Spring(0, 260, 13), pop: new Stage.Spring(0, 60, 5), tilt: 0 }
    this.feel(this.mood)
  },

  /** Says one of the lines for `topic`, not the one it said last. */
  say(topic, mood, { value, loud = false } = {}) {
    const entry = LINES[topic]
    const options = typeof entry === 'function' ? entry(value) : entry
    const fresh = options.filter(text => text !== this.lastSaid)
    const pool = fresh.length ? fresh : options
    this.lastSaid = pool[Math.floor(Math.random() * pool.length)]
    this.line.textContent = this.lastSaid
    this.bubble.classList.toggle('loud', loud)
    this.bubble.classList.remove('pop')
    void this.bubble.offsetWidth // Restarts the animation.
    this.bubble.classList.add('pop')
    this.feel(mood)
    sound.speak(mood)
    this.talking = 0.5
  },

  feel(mood) {
    const startled = mood !== this.mood
    this.mood = mood
    if (!this.head) return
    for (const name in this.mouths) this.mouths[name].visible = name === mood
    this.sweat.visible = mood === 'nervous'
    if (startled && mood === 'shock') this.at.dip.speed = 5
    // Losing blows its head off, onto a spring.
    this.at.pop.goal = mood === 'dead' ? 0.3 : 0
    if (startled && mood === 'dead') this.at.pop.speed = 9
  },

  /** Slides the head above a column. */
  moveTo(col) {
    this.col = Math.max(0.7, Math.min(5.3, col))
    this.stage.style.setProperty('--at', col)
  },

  /** Steps aside when your disc is right in front of its face. */
  makeRoom(col) {
    if (Math.abs(col - this.col) >= 1.7) return
    const right = col < 2 || (col < 5 && this.col > col)
    this.moveTo(right ? col + 1.8 : col - 1.8)
  },

  /** Points the eyes at a column. */
  lookAt(col) {
    this.look = { x: Math.max(-1, Math.min(1, (col - this.col) * 0.45)), y: -0.7 }
  },

  lookAhead() {
    this.look = { x: 0, y: -0.1 }
  },

  /** A nod as it lets go of a disc. */
  nod() {
    this.at.dip.speed = -4.5
  },

  draw(seconds) {
    this.clock += seconds
    const { at, mood, clock, skull } = this
    const pose = POSES[mood]
    const before = at.x
    at.x = approach(at.x, this.col + 0.5, 11, seconds)
    const speed = (at.x - before) / Math.max(seconds, 0.001)
    at.tilt = approach(at.tilt, Math.max(-0.35, Math.min(0.35, -speed * 0.05)), 12, seconds)
    this.talking = Math.max(0, (this.talking ?? 0) - seconds)

    const lively = calm ? 0 : 1
    const laugh = mood === 'laugh' ? Math.sin(clock * 15) * lively : 0
    const shiver = mood === 'nervous' ? Math.sin(clock * 55) * 0.025 * lively : 0
    const chat = this.talking > 0 ? Math.abs(Math.sin(clock * 22)) * 0.05 * lively : 0
    const pop = Math.max(0, calm ? at.pop.goal : at.pop.move(seconds))
    const dip = calm ? 0 : at.dip.move(seconds) * 0.4
    this.head.position.x = at.x
    skull.position.set(shiver, pop + dip + chat + Math.abs(laugh) * 0.1 + Math.sin(clock * 2) * 0.015 * lively, 0)
    skull.rotation.z = at.tilt + laugh * 0.07 + (mood === 'dead' ? Math.sin(clock * 3) * 0.14 * lively : 0)
    skull.rotation.y = this.look.x * 0.35 + (mood === 'dead' ? Math.sin(clock * 2.1) * 0.3 * lively : 0)
    skull.rotation.x = mood === 'laugh' ? -0.18 : mood === 'think' ? 0.06 : 0.02
    this.spring.visible = pop > 0.04
    this.spring.scale.y = 0.35 + pop
    this.wire.rotation.z = -at.tilt * 1.6 + laugh * 0.2 + Math.sin(clock * 2.6) * 0.05 * lively
    this.bulb.material.emissiveIntensity = mood === 'think' ? 0.7 + Math.sin(clock * 11) * 0.7
      : mood === 'shock' || mood === 'nervous' ? 1.2 : 0
    this.sweat.position.y = 0.34 - (clock * 0.7 % 1) * 0.3

    const blink = clock % 3.7 < 0.13
    for (const { side, pupil, shine, lid, cross, eye } of this.eyes) {
      const dead = mood === 'dead'
      const small = mood === 'shock' ? 0.075 : 0.12
      pupil.position.x = approach(pupil.position.x, this.look.x * 0.12, 16, seconds)
      pupil.position.y = approach(pupil.position.y, this.look.y * 0.1, 16, seconds)
      pupil.scale.set(small, small, 0.07)
      shine.position.set(pupil.position.x + 0.045, pupil.position.y + 0.05, 0.19)
      pupil.visible = shine.visible = !dead
      cross.visible = dead
      const shut = blink && !dead ? 1 : pose.lid
      eye.userData.shut = approach(eye.userData.shut ?? shut, shut, blink ? 45 : 14, seconds)
      // The lid is half a ball that turns down over the eye.
      lid.rotation.x = -Math.PI / 2 + eye.userData.shut * Math.PI * 0.95
      lid.rotation.z = approach(lid.rotation.z, side * -pose.slant, 12, seconds)
      lid.visible = eye.userData.shut > 0.05
    }

    for (const { arm, side, swing } of this.arms) {
      swing.goal = pose.arms + (mood === 'laugh' ? laugh * 0.25 : Math.sin(clock * 1.8 + side) * 0.05 * lively)
      arm.rotation.z = side * (calm ? swing.goal : swing.move(seconds))
      arm.position.y = 3.6 + board.body.position.y
    }
  },
}
