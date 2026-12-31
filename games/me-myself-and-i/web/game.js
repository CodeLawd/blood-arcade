// The game: input, loops, and what the page says. The rules live in Blood, see engine.js.

const STEP_MS = 150
const REPEAT_AFTER_MS = 230
const REPLAY_STEP_MS = 260
const SAVE_KEY = 'me-myself-and-i'

const find = (id) => document.getElementById(id)
const pick = (list) => list[Math.floor(Math.random() * list.length)]

const KEYBOARD = {
  ArrowUp: KEY.up, ArrowRight: KEY.right, ArrowDown: KEY.down, ArrowLeft: KEY.left,
  KeyW: KEY.up, KeyD: KEY.right, KeyS: KEY.down, KeyA: KEY.left, Space: KEY.wait,
}

let engine
let scene
let room
let past = [] // Keys of every recorded self, oldest first.
let keys = [] // Keys of the current self so far.
let mode = 'play' // play, rewind, won, full or watch
let hint = null
let queue = [] // What was pressed while the last step was still moving.
let held = null
let heldSince = 0
let leftButton = false
let bubbled = false
let onCard = {}
let best = loadBest()

function loadBest() {
  try {
    return JSON.parse(localStorage.getItem(SAVE_KEY)) ?? {}
  } catch {
    return {}
  }
}

function saveBest() {
  try {
    localStorage.setItem(SAVE_KEY, JSON.stringify(best))
    // The lobby shows this line on the game's cabinet.
    const stars = ROOMS.reduce((sum, _, number) => sum + starsFor(engine.room(number), best[number]), 0)
    localStorage.setItem('arcade-me-myself-and-i', `${stars} of ${ROOMS.length * 3} stars`)
  } catch {
    // Private windows may refuse storage. The game works without it.
  }
}

// --- Loops ---

const tapes = () => [...past, keys].map(toTape)
const me = () => past.length
const slotsLeft = () => room.crew - past.length - 1

const framesNow = () => engine.play(room.number, tapes(), keys.length)
const frameNow = () => framesNow().at(-1)

function openRoom(number) {
  room = engine.room(number)
  past = []
  scene.setRoom(room)
  closeCard()
  buildRooms()
  startLoop()
}

function startLoop() {
  keys = []
  mode = 'play'
  hint = null
  queue = []
  leftButton = false
  bubbled = false
  scene.setMood('play')
  scene.show(framesNow(), tapes(), 0)
  scene.popIn(me())
  if (past.length > 0) sound.arrive()
  buildCrew()
  refresh()
}

function step(key) {
  if (mode !== 'play') return
  const tick = keys.length
  if (hint && key !== keyAt(hint.tape, tick)) hint = null
  keys.push(key)
  const frames = framesNow()
  const bumped = frames.at(-1).selves[me()].bumped
  if (bumped) sound.bump()
  else if (key === KEY.wait) sound.wait()
  else sound.step()
  if (LOOP - keys.length < 3) sound.hurry()
  setClock(LOOP - keys.length)
  scene.show(frames, tapes(), tick)
  scene.run(tick, tick + 1, STEP_MS, () => afterStep(frames[tick], frames[tick + 1]))
}

function afterStep(before, now) {
  react(before, now)
  if (now.won) return win()
  if (keys.length === LOOP) return rewind()
  refresh()
}

// The current self becomes a past self, and a new one walks in.
function rewind() {
  if (mode !== 'play' || keys.length === 0) return
  if (slotsLeft() === 0) return runOut()
  mode = 'rewind'
  runBackwards(() => {
    past.push(keys)
    startLoop()
    say(Math.floor(Math.random() * past.length), CHATTER.again)
  })
}

function runBackwards(done) {
  sound.rewind()
  scene.hush()
  setClock(LOOP)
  scene.run(keys.length, 0, 450 + keys.length * 45, done)
}

// Takes back this loop, or the last recorded one if this loop has not started.
function undo() {
  if (!['play', 'full'].includes(mode)) return
  closeCard()
  if (keys.length > 0) {
    mode = 'rewind'
    runBackwards(startLoop)
  } else if (past.length > 0) {
    past.pop()
    startLoop()
  }
}

// --- What happens on stage ---

function say(who, lines) {
  if (who < 0) return
  scene.say(who, pick(lines))
}

function react(before, now) {
  const opened = now.doors & ~before.doors
  const shut = before.doors & ~now.doors
  if (opened) sound.open()
  if (shut) sound.shut()
  if (shut && room.number === 0) leftButton = true

  if (now.holder >= 0 && now.holder !== before.holder) {
    sound.quack()
    scene.burst(now.selves[now.holder].cell, 14, ['#ffc928', '#fff3bf'])
    if (before.holder >= 0) say(before.holder, CHATTER.robbed)
  }
  if (before.holder >= 0 && now.holder < 0) {
    sound.chute()
    scene.burst(now.loot, 14, ['#ffc928', '#f2b90f'])
  }

  now.selves.forEach((self, who) => {
    const earlier = before.selves[who]
    if (self.zapped && !earlier.zapped) {
      sound.zap()
      scene.shake(0.16)
      scene.burst(self.cell, 24, ['#ff2d4b', '#ffc928', '#5b5263'], 4)
      say(who, CHATTER.zapped)
    }
    if (who === me() || bubbled) return
    const done = keys.length > tapeLength(toTape(past[who])) + 1
    const meeting = self.cell === now.selves[me()].cell && self.cell !== room.start
    if (self.bumped) chat(who, CHATTER.bump)
    else if (meeting && !self.zapped) chat(who, CHATTER.meet)
    else if (done && 'abc'.includes(room.tiles[self.cell]) && !self.zapped) chat(who, CHATTER.holding)
  })
}

// One remark in each loop is funny. Ten are not.
function chat(who, lines) {
  bubbled = true
  say(who, lines)
}

function win() {
  mode = 'won'
  const crew = past.length + 1
  best[room.number] = Math.min(best[room.number] ?? Infinity, crew)
  saveBest()
  buildRooms()
  sound.win()
  setLine('')
  scene.pointer.cell = null
  scene.pointer.hintKey = null
  scene.setMood('party')
  scene.confetti()
  scene.burst(room.tiles.indexOf('E'), 40, ['#ffc928', '#e63946', '#2f7df6', '#17b8a6', '#fffaf0'], 5)

  const last = room.number === engine.roomCount - 1
  const finished = tapes()
  openCard({
    title: last ? 'You robbed the place!' : `Out with ${crew} of you!`,
    text: crew === room.fewest
      ? 'That’s the fewest possible. The computer tried every other way.'
      : `So close! It can be done with ${room.fewest}. Fancy another go?`,
    stars: starsFor(room, crew),
    main: last ? ['Back to room 1', () => openRoom(0)] : ['Next room', () => openRoom(room.number + 1)],
    share: () => share(finished),
    again: () => openRoom(room.number),
  })
  setTimeout(() => replay('won', finished, keys.length), 2600)
}

function runOut() {
  mode = 'full'
  sound.lose()
  setLine('')
  openCard({
    title: 'That’s all of you.',
    text: `${room.crew} of you in one room, and still no duck.`,
    main: ['Undo last loop', undo],
    again: () => openRoom(room.number),
  })
}

// Plays the finished heist over and over behind the card.
function replay(during, heist, ticks) {
  if (mode !== during || scene.busy()) return
  const number = room.number
  scene.setMood('film')
  scene.show(engine.play(number, heist, ticks), heist, 0)
  scene.run(0, ticks, ticks * REPLAY_STEP_MS, () => {
    scene.setMood('party')
    setTimeout(() => room.number === number && replay(during, heist, ticks), 1800)
  })
}

// --- Hints ---

function askHint() {
  if (mode !== 'play') return
  if (keys.length > 0) startLoop()
  const { needed, tape } = engine.hint(room.number, past.map(toTape))
  if (needed === HINT_STUCK) return refresh(SAY.hintStuck)
  if (needed === HINT_UNKNOWN) return refresh(SAY.hintUnknown)
  hint = { tape, length: needed > 1 ? tapeLength(tape) : LOOP }
  refresh()
}

// --- The page around the stage ---

function refresh(message) {
  const frame = frameNow()
  const self = frame.selves[me()]
  const tile = room.tiles[self.cell]
  const onButton = 'abc'.includes(tile)
  const hintDone = hint !== null && keys.length >= hint.length
  const nextKey = hint && !hintDone ? keyAt(hint.tape, keys.length) : null

  setClock(LOOP - keys.length)
  setLine(message ?? hintLine(hintDone, nextKey) ?? coachLine(frame, onButton))
  scene.pointer.hintKey = nextKey
  scene.pointer.cell = hint ? null : targetCell(frame, onButton)

  const droppedDuck = frame.holder < 0 && frame.loot === room.tiles.indexOf('o')
  const jobDone = !hint && slotsLeft() > 0 && (onButton || self.zapped || (droppedDuck && past.length === 0))
  find('rewind').classList.toggle('pulse', hintDone || jobDone)
  find('rewind').disabled = keys.length === 0
  find('undo').disabled = keys.length === 0 && past.length === 0
  find('undo').classList.toggle('pulse', message === SAY.hintStuck)
  for (const button of document.querySelectorAll('#pad button')) {
    button.classList.toggle('pulse', nextKey !== null && Number(button.dataset.key) === nextKey)
  }
}

function hintLine(done, key) {
  if (!hint) return null
  if (done) return SAY.hintRewind
  return key === KEY.wait ? SAY.hintWait : SAY.hintMove[key]
}

function coachLine(frame, onButton) {
  if (frame.selves[me()].zapped) return slotsLeft() > 0 ? SAY.zapped : SAY.zappedLast
  if (frame.holder === me()) return SAY.carrying
  if (frame.holder >= 0) return SAY.pastCarries
  const words = ROOMS[room.number]
  if (room.number === 0 && past.length === 0) {
    if (onButton) return SAY.heldFirst
    return leftButton ? SAY.letGo : words.line
  }
  if (room.number === 0 && !pastHoldsDoor()) return SAY.pastMissed
  return past.length > 0 ? words.later : words.line
}

const pastHoldsDoor = () => engine.play(room.number, past.map(toTape), LOOP).at(-1).doors !== 0

// The first room points at every step. After that, only the way out.
function targetCell(frame, onButton) {
  if (frame.holder === me()) return room.tiles.indexOf('E')
  if (room.number > 0) return null
  if (past.length === 0) return onButton ? null : room.tiles.indexOf('a')
  return frame.holder < 0 && pastHoldsDoor() ? frame.loot : null
}

function setLine(text) {
  if (find('line').textContent !== text) find('line').textContent = text
}

function setClock(seconds) {
  find('seconds').textContent = seconds
  find('clock').style.setProperty('--left', seconds / LOOP)
  find('clock').classList.toggle('late', seconds <= 3)
}

// Three stars for the fewest selves possible, one less for each spare one.
const starsFor = ({ fewest }, crew) => (crew ? Math.max(1, 3 - (crew - fewest)) : 0)

function buildRooms() {
  find('rooms').replaceChildren(...ROOMS.map((words, number) => {
    const button = document.createElement('button')
    const stars = starsFor(engine.room(number), best[number])
    button.textContent = number + 1
    button.dataset.stars = '★'.repeat(stars)
    button.title = words.title
    button.setAttribute('aria-label', `Room ${number + 1}: ${words.title}${stars ? `, ${stars} of 3 stars` : ''}`)
    if (number === room.number) button.setAttribute('aria-current', 'true')
    button.classList.toggle('done', number in best)
    button.onclick = () => openRoom(number)
    return button
  }))
}

// One face for each self the room allows. Empty places show how many more may come.
function buildCrew() {
  find('crew').replaceChildren(...NAMES.slice(0, room.crew).map((name, who) => {
    const place = document.createElement('div')
    place.className = who < me() ? 'past' : who === me() ? 'now' : 'empty'
    const face = document.createElement('canvas')
    face.width = face.height = 96
    if (who <= me()) scene.face(who, face)
    const label = document.createElement('span')
    label.textContent = name
    place.append(face, label)
    return place
  }))
}

function openCard({ title, text, main, share, again, stars }) {
  showStars(stars)
  find('card-title').textContent = title
  find('card-text').textContent = text
  find('card-main').textContent = main[0]
  find('card-share').textContent = 'Share'
  find('card-share').hidden = !share
  find('card-again').hidden = !again
  find('card-again').textContent = mode === 'full' ? 'Start over' : 'Again'
  onCard = { main: main[1], share, again }
  find('card').hidden = false
  find('controls').classList.add('away')
}

// Stars land one after the other, each with its own note.
function showStars(count) {
  find('stars').hidden = !count
  if (!count) return
  find('stars').setAttribute('aria-label', `${count} of 3 stars`)
  find('stars').replaceChildren(...[0, 1, 2].map((i) => {
    const star = document.createElement('i')
    star.textContent = '★'
    star.className = i < count ? 'on' : ''
    star.style.animationDelay = `${0.35 + i * 0.22}s`
    if (i < count) sound.star(i)
    return star
  }))
}

function closeCard() {
  onCard = {}
  find('card').hidden = true
  find('controls').classList.remove('away')
}

// --- Sharing. A link holds the room and every tape: #2-1a2b-3c4d ---

async function share(heist) {
  const code = [room.number + 1, ...heist.map((tape) => tape.toString(36))].join('-')
  const url = `${location.href.split('#')[0]}#${code}`
  const text = shareText(heist.length)
  try {
    if (navigator.share && matchMedia('(pointer: coarse)').matches) {
      await navigator.share({ text, url })
      return
    }
    await navigator.clipboard.writeText(`${text} ${url}`)
    find('card-share').textContent = 'Link copied!'
  } catch (error) {
    if (error.name !== 'AbortError') window.prompt('Copy this link:', `${text} ${url}`)
  }
}

// Plays a shared heist, if the link holds one that Blood agrees is a win.
function openLink() {
  const [number, ...codes] = location.hash.slice(1).split('-')
  const index = Number(number) - 1
  if (!Number.isInteger(index) || index < 0 || index >= engine.roomCount || codes.length === 0) return false
  const heist = codes.map((code) => parseInt(code, 36))
  if (heist.length > engine.room(index).crew || !heist.every(isTape)) return false
  const ticks = engine.play(index, heist, LOOP).findIndex((frame) => frame.won)
  if (ticks < 0) return false

  openRoom(index)
  mode = 'watch'
  setLine(ROOMS[index].title)
  scene.pointer.cell = null
  openCard({
    title: `They escaped with ${heist.length} of them.`,
    text: 'Can you?',
    main: ['My turn', () => {
      history.replaceState(null, '', location.href.split('#')[0])
      openRoom(index)
    }],
  })
  replay('watch', heist, ticks)
  return true
}

// --- Input ---

function hold(key) {
  sound.wake()
  held = key
  heldSince = performance.now()
  soon(() => step(key))
}

// Runs an action once the current step has landed, so quick fingers lose nothing.
function soon(action) {
  if (mode === 'play' && queue.length < 3) queue.push(action)
  else if (mode === 'full') action()
}

const release = () => { held = null }

function takeInput(now) {
  requestAnimationFrame(takeInput)
  if (mode !== 'play' || scene.busy()) return
  if (queue.length > 0) {
    queue.shift()()
  } else if (held !== null && now - heldSince > REPEAT_AFTER_MS) {
    step(held)
  }
}

function toggleSound() {
  const on = find('mute').getAttribute('aria-pressed') !== 'true'
  find('mute').setAttribute('aria-pressed', on)
  sound.setOn(on)
}

function onKeyDown(event) {
  if (event.metaKey || event.ctrlKey || event.altKey) return
  sound.wake()
  const onControl = document.activeElement?.tagName === 'BUTTON'
  if (onControl && ['Space', 'Enter'].includes(event.code)) return
  if (event.code in KEYBOARD) {
    event.preventDefault()
    if (!event.repeat) hold(KEYBOARD[event.code])
    return
  }
  if (event.repeat) return
  if (event.code === 'Enter') onCard.main?.()
  if (event.code === 'KeyR') soon(rewind)
  if (event.code === 'KeyZ' || event.code === 'Backspace') soon(undo)
  if (event.code === 'KeyH') soon(askHint)
  if (event.code === 'KeyM') toggleSound()
}

// Swipe on the room to walk. Keep the finger down to keep walking.
function listenForSwipes(board) {
  let origin = null
  board.addEventListener('pointerdown', (event) => {
    board.setPointerCapture(event.pointerId)
    origin = [event.clientX, event.clientY]
  })
  board.addEventListener('pointermove', (event) => {
    if (!origin) return
    const dx = event.clientX - origin[0]
    const dy = event.clientY - origin[1]
    if (Math.max(Math.abs(dx), Math.abs(dy)) < 26) return
    origin = [event.clientX, event.clientY]
    const key = Math.abs(dx) > Math.abs(dy)
      ? (dx > 0 ? KEY.right : KEY.left)
      : (dy > 0 ? KEY.down : KEY.up)
    if (key !== held) hold(key)
  })
  for (const end of ['pointerup', 'pointercancel']) {
    board.addEventListener(end, () => { origin = null; release() })
  }
}

function listen() {
  addEventListener('keydown', onKeyDown)
  addEventListener('keyup', (event) => { if (KEYBOARD[event.code] === held) release() })
  addEventListener('blur', release)
  addEventListener('hashchange', openLink)
  // A clicked button lets go of the keyboard, so Space goes back to meaning "wait".
  addEventListener('click', (event) => {
    sound.wake()
    if (event.detail > 0) event.target.closest('button')?.blur()
  })
  for (const button of document.querySelectorAll('#pad button')) {
    button.addEventListener('pointerdown', () => hold(Number(button.dataset.key)))
    for (const end of ['pointerup', 'pointercancel', 'pointerleave']) button.addEventListener(end, release)
    button.addEventListener('contextmenu', (event) => event.preventDefault())
    button.addEventListener('click', (event) => { if (event.detail === 0) soon(() => step(Number(button.dataset.key))) })
  }
  listenForSwipes(find('board'))
  find('rewind').onclick = () => soon(rewind)
  find('undo').onclick = () => soon(undo)
  find('hint').onclick = () => soon(askHint)
  find('mute').onclick = toggleSound
  find('card-main').onclick = () => onCard.main?.()
  find('card-share').onclick = () => onCard.share?.()
  find('card-again').onclick = () => onCard.again?.()
}

async function start() {
  engine = await startEngine()
  scene = createScene(find('board'))
  listen()
  if (!openLink()) {
    const firstUndone = ROOMS.findIndex((_, number) => !(number in best))
    openRoom(Math.max(firstUndone, 0))
  }
  requestAnimationFrame(takeInput)
}

start()
