// Runs a game: takes your input, asks Blood for the rules and the robot's moves, and tells
// `board` and `robot` what to show. No rule of the game is written in JavaScript.

const HARD = 2
const LEVEL_NAMES = ['easy', 'medium', 'hard']
const THINK_MS = 2500
const HINT_MS = 1500
/** Even an instant answer waits this long, or the robot would seem to cheat. */
const MIN_THINK_MS = 650
/** A change in the robot's guess that is worth a remark. */
const BIG_SWING = 6

const $ = id => document.getElementById(id)
const wasm = Uint8Array.from(atob($('wasm').textContent.trim()), char => char.charCodeAt(0))
/** The exports of `exports.blood`, once `load` has run. */
let blood

async function load() {
  const { instance } = await WebAssembly.instantiate(wasm)
  blood = instance.exports
  blood.__wasm_call_ctors?.()
}

// The rules, answered by Blood. A position is one number.
const rules = {
  start: () => blood.smirk_start(),
  drop: (code, col) => blood.smirk_drop(code, col),
  outcome: code => ['playing', 'first', 'second', 'draw'][blood.smirk_outcome(code)],
  line: code => blood.smirk_line(code),
  canWin: code => blood.smirk_wins(code, 0) !== 0n,
  isThreatened: code => blood.smirk_wins(code, 1) !== 0n,
  lastDisc: score => blood.smirk_last_disc(score),
}

const saved = store.read('settings') ?? {}
const game = {
  level: LEVEL_NAMES[saved.level] ? saved.level : 1,
  youStart: saved.youStart !== false,
  /** Columns played, and the position after each one. `codes[0]` is the empty board. */
  played: [],
  codes: [],
  /** 'you', 'robot', 'moving' while something falls, 'replay', or 'over'. */
  turn: 'moving',
  /** The robot's last score, to notice when a move changed its mind. */
  score: null,
  undos: 0,
  hints: 0,
  /** Smirk mentions a certain draw only once. */
  saidDraw: false,
  /** True while you look at a game from a link. */
  watching: false,
  /** Goes up whenever the game is changed from outside; older animations then stop. */
  epoch: 0,
  /** Undo at the end must not let one game count twice. */
  counted: false,
}

/** Wins by level, kept between visits: { you, robot, streak }. */
const records = store.read('records') ?? {}
const recordOf = level => (records[level] ??= { you: 0, robot: 0, streak: 0 })

const now = () => game.codes.at(-1)
const ownerOf = index => ((index % 2 === 0) === game.youStart ? 'you' : 'robot')
/** How many discs each player needed: 23 discs are 12 moves of the player who started. */
const movesOf = discs => Math.ceil(discs / 2)

// The brain: one worker that thinks about one position at a time.

const brain = { worker: null, next: 1, job: null }

function startBrain() {
  const source = new Blob([$('worker-source').textContent], { type: 'text/javascript' })
  const url = URL.createObjectURL(source)
  brain.worker = new Worker(url)
  brain.worker.onmessage = ({ data }) => {
    if (brain.job?.id !== data.id) return
    if (data.last) {
      const { finish } = brain.job
      brain.job = null
      finish(data)
    } else {
      brain.job.progress(data)
    }
  }
  brain.worker.onerror = () => {
    brain.worker.terminate()
    brain.worker = null
    const job = brain.job
    brain.job = null
    if (!job) return
    game.epoch += 1
    game.turn = 'over'
    robot.say('broken', 'dead')
    refresh()
  }
  brain.worker.postMessage({ wasm })
}

/** Resolves with the finished thought. A cancelled thought never resolves. */
function think(code, level, ms, progress) {
  if (!brain.worker) startBrain()
  const id = brain.next
  brain.next += 1
  return new Promise(finish => {
    brain.job = { id, progress, finish }
    const seed = BigInt(Math.floor(Math.random() * 2 ** 48))
    brain.worker.postMessage({ id, code, level, seed, ms })
  })
}

function stopThinking() {
  if (brain.job) brain.worker.postMessage({ id: null })
  brain.job = null
}

/** The real numbers from the search. Some moves need none: a win in one, or anything on Easy. */
function showNumbers({ nodes, depth, score }) {
  if (nodes) showLead(score)
  $('readout').textContent = nodes
    ? `${nodes.toLocaleString('en', innerWidth < 480 ? { notation: 'compact' } : {})} positions · ${depth} discs ahead`
    : 'Did not even think'
}

/** Your share of the tug of war. A proven win pulls it all the way. */
function showLead(score) {
  const share = rules.lastDisc(score) ? (score > 0 ? 0.03 : 0.97) : 1 / (1 + Math.exp(score / 9))
  $('lead').style.setProperty('--share', share)
}

// Playing

/** Drops a disc for whoever's turn it is. Resolves to false if the game changed meanwhile. */
async function place(col) {
  const epoch = game.epoch
  const code = rules.drop(now(), col)
  const owner = ownerOf(game.played.length)
  const row = game.played.filter(other => other === col).length
  game.played.push(col)
  game.codes.push(code)
  board.hold(null)
  board.point(null)
  refresh()
  if (owner === 'robot') robot.nod()
  await board.drop(col, row, owner)
  return epoch === game.epoch
}

async function yourMove(col) {
  if (game.turn !== 'you') return
  const before = now()
  if (!rules.drop(before, col)) {
    board.refuse()
    robot.say('full', 'smug')
    return
  }
  stopThinking()
  game.turn = 'moving'
  robot.lookAt(col)
  if (!await place(col)) return
  if (rules.outcome(now()) !== 'playing') return finish()
  react(before)
  robotMove()
}

/** What the robot blurts out right after your move. */
function react(before) {
  if (rules.canWin(before)) return robot.say('missedWin', 'laugh')
  if (rules.canWin(now())) return robot.say('gift', 'smug')
  if (rules.isThreatened(now())) return robot.say('sawThreat', 'shock')
  if (rules.isThreatened(before)) return robot.say('blocked', 'nervous')
  robot.say('thinking', 'think')
}

async function robotMove() {
  const epoch = game.epoch
  game.turn = 'robot'
  refresh()
  // The head follows the column the search likes best so far.
  const consider = thought => {
    robot.moveTo(thought.col)
    robot.lookAt(thought.col)
    showNumbers(thought)
  }
  const [thought] = await Promise.all([think(now(), game.level, THINK_MS, consider), wait(MIN_THINK_MS)])
  if (epoch !== game.epoch) return
  consider(thought)
  robot.moveTo(thought.col)
  await wait(200)
  if (epoch !== game.epoch) return
  game.turn = 'moving'
  if (!await place(thought.col)) return
  if (rules.outcome(now()) !== 'playing') return finish()
  comment(thought)
  yourTurn()
}

/** What the robot says once its disc is down. Certain words need a certain score. */
function comment(thought) {
  const { score, done } = thought
  const last = rules.lastDisc(score)
  const before = game.score
  game.score = score
  const left = last - game.played.length
  if (last && score > 0) {
    if (left <= 2) return robot.say('winNext', 'laugh', { loud: true })
    return robot.say('win', 'laugh', { value: left / 2, loud: true })
  }
  if (last) return robot.say('loss', 'nervous', { value: movesOf(left) })
  if (rules.isThreatened(now())) return robot.say('myThreat', 'smug')
  // Hard only stops by itself with a guess-free score, and a score of 0 is then a draw.
  if (game.level === HARD && done === 1 && !game.saidDraw) {
    game.saidDraw = true
    return robot.say('provenDraw', 'smug')
  }
  if (before !== null && score - before >= BIG_SWING) return robot.say('badMove', 'laugh')
  if (before !== null && before - score >= BIG_SWING) return robot.say('goodMove', 'nervous')
  robot.say('calm', 'smug')
}

function yourTurn() {
  game.turn = 'you'
  if (matchMedia('(hover: hover)').matches) aim(hover)
  refresh()
}

function finish() {
  const outcome = rules.outcome(now())
  const replay = game.turn === 'replay'
  const count = movesOf(game.played.length)
  const youWon = outcome === (game.youStart ? 'first' : 'second')
  game.turn = 'over'
  board.finish(rules.line(now()), outcome === 'draw' ? null : youWon ? 'crying' : 'laughing')
  $('lead').style.setProperty('--share', outcome === 'draw' ? 0.5 : youWon ? 1 : 0)
  const streak = replay ? 0 : keepScore(outcome, youWon)
  if (outcome === 'draw') {
    robot.say(replay ? 'replayDraw' : 'draw', 'think', { loud: true })
    sound.shrug()
  } else if (youWon) {
    if (streak > 1) robot.say('streak', 'dead', { value: streak, loud: true })
    else robot.say(replay ? 'replayYouWon' : 'youWon', 'dead', { value: count, loud: true })
    sound.fanfare()
    board.celebrate()
  } else {
    if (streak < -1) robot.say('ended', 'laugh', { value: -streak, loud: true })
    else robot.say(replay ? 'replayRobotWon' : 'robotWon', 'laugh', { value: count, loud: true })
    board.stage.shake(0.12)
    sound.laugh()
  }
  robot.lookAhead()
  refresh()
}

/**
 * Counts a finished game once. Returns your streak after a win, or minus the streak a loss ended.
 * A win with undo or hints still counts, but makes no streak.
 */
function keepScore(outcome, youWon) {
  game.won = youWon
  if (game.counted || outcome === 'draw') return 0
  game.counted = true
  const record = recordOf(game.level)
  const before = record.streak
  record[youWon ? 'you' : 'robot'] += 1
  if (!youWon) record.streak = 0
  else if (!game.undos && !game.hints) record.streak += 1
  store.write('records', records)
  store.tellLobby(`${Object.values(records).filter(({ you }) => you).length} of 3 robots beaten`)
  const tally = $(youWon ? 'your-wins' : 'its-wins')
  tally.classList.remove('bump')
  void tally.offsetWidth // Restarts the animation.
  tally.classList.add('bump')
  return youWon ? record.streak : -before
}

// Buttons

async function newGame() {
  game.epoch += 1
  const epoch = game.epoch
  stopThinking()
  Object.assign(game, {
    played: [],
    codes: [rules.start()],
    turn: 'moving',
    score: null,
    undos: 0,
    hints: 0,
    saidDraw: false,
    counted: false,
    won: false,
  })
  $('lead').style.setProperty('--share', 0.5)
  clearLink()
  board.hold(null)
  robot.feel('smug')
  robot.moveTo(3)
  robot.lookAhead()
  $('readout').textContent = 'Ready'
  refresh()
  await board.empty()
  if (epoch !== game.epoch) return
  if (game.youStart) {
    robot.say('youStart', 'smug')
    game.turn = 'you'
    board.hold(3, { waiting: true })
    robot.makeRoom(3)
    robot.lookAt(3)
    refresh()
  } else {
    robot.say('robotStarts', 'smug')
    robotMove()
  }
}

/** Goes back to your last decision, taking the robot's answer away too. */
function undo() {
  const yours = game.played.findLastIndex((_, index) => ownerOf(index) === 'you')
  if (yours < 0 || game.turn === 'replay') return
  game.epoch += 1
  stopThinking()
  board.settle()
  game.won = false
  while (game.played.length > yours) {
    game.played.pop()
    game.codes.pop()
    board.lift()
  }
  game.undos += 1
  game.score = null
  robot.say('undo', 'smug')
  yourTurn()
}

async function hint() {
  if (game.turn !== 'you' || brain.job) return
  const epoch = game.epoch
  const code = now()
  game.hints += 1
  robot.feel('think')
  const look = thought => {
    robot.lookAt(thought.col)
    showNumbers(thought)
  }
  const job = think(code, HARD, HINT_MS, look)
  refresh()
  const thought = await job
  if (epoch !== game.epoch || code !== now()) return
  const last = rules.lastDisc(thought.score)
  const topic = !last ? 'hint' : thought.score > 0 ? 'hintWin' : 'hintLost'
  robot.say(topic, last && thought.score < 0 ? 'laugh' : 'nervous', { value: thought.col + 1 })
  robot.lookAt(thought.col)
  board.point(thought.col)
  refresh()
}

// Sharing. A link carries who started (y or r), the level and the columns: #y2-4435...

function linkCode() {
  return `${game.youStart ? 'y' : 'r'}${game.level}-${game.played.map(col => col + 1).join('')}`
}

function readLink() {
  const match = location.hash.match(/^#([yr])([012])-([1-7]{7,42})$/)
  if (!match) return null
  const played = [...match[3]].map(digit => Number(digit) - 1)
  let code = rules.start()
  for (const col of played) {
    code = rules.drop(code, col)
    if (!code) return null
  }
  if (rules.outcome(code) === 'playing') return null
  return { youStart: match[1] === 'y', level: Number(match[2]), played }
}

function clearLink() {
  if (location.hash) history.replaceState(null, '', location.pathname + location.search)
}

function shareText() {
  const outcome = rules.outcome(now())
  const count = movesOf(game.played.length)
  const youWon = outcome === (game.youStart ? 'first' : 'second')
  const level = LEVEL_NAMES[game.level]
  let title = `The robot beat me at Connect 4 in ${moves(count)} on ${level}. Avenge me.`
  if (youWon) title = `I beat the robot at Connect 4 in ${moves(count)} on ${level}!`
  if (outcome === 'draw') title = `I drew with the robot at Connect 4 on ${level}.`
  if (youWon && !game.undos && !game.hints) title += ' No undo, no hints.'

  const heights = Array(7).fill(0)
  const rows = Array.from({ length: 6 }, () => Array(7).fill('⚫'))
  game.played.forEach((col, index) => {
    rows[5 - heights[col]][col] = ownerOf(index) === 'you' ? '🔴' : '😏'
    heights[col] += 1
  })
  const parts = [title, rows.map(row => row.join('')).join('\n')]
  // A file:// address would only show where this file sits on your computer.
  if (location.protocol.startsWith('http')) {
    parts.push(`Watch it: ${location.origin}${location.pathname}#${linkCode()}`)
  }
  return parts.join('\n')
}

async function share() {
  const text = shareText()
  const button = $('share')
  try {
    if (navigator.share && matchMedia('(pointer: coarse)').matches) {
      await navigator.share({ text })
      return
    }
    await navigator.clipboard.writeText(text)
    button.textContent = 'Copied!'
  } catch (error) {
    if (error.name === 'AbortError') return
    button.textContent = 'Could not copy'
  }
  setTimeout(() => { button.textContent = 'Share' }, 1600)
}

/** Plays a finished game again from the start. */
async function replay(played = [...game.played]) {
  game.epoch += 1
  const epoch = game.epoch
  Object.assign(game, { played: [], codes: [rules.start()], turn: 'replay' })
  board.hold(null)
  robot.moveTo(3)
  robot.lookAhead()
  robot.say('replay', 'smug')
  refresh()
  await board.empty()
  for (const col of played) {
    await wait(420)
    if (epoch !== game.epoch) return
    if (ownerOf(game.played.length) === 'robot') robot.moveTo(col)
    robot.lookAt(col)
    if (!await place(col)) return
  }
  finish()
}

/** Makes the buttons match the state of the game. */
function refresh() {
  const over = game.turn === 'over'
  const record = recordOf(game.level)
  document.body.dataset.level = game.level
  $('your-wins').textContent = record.you
  $('its-wins').textContent = record.robot
  const next = LEVEL_NAMES[game.level + 1]
  $('harder').hidden = !(over && game.won && next)
  $('harder').textContent = `Try ${next}`
  const undoable = game.played.some((_, index) => ownerOf(index) === 'you')
  $('undo').hidden = game.turn === 'replay' || game.watching
  $('undo').disabled = !undoable
  $('hint').hidden = over || game.turn === 'replay'
  $('hint').disabled = game.turn !== 'you' || Boolean(brain.job)
  $('share').hidden = !over || !game.played.length
  $('replay').hidden = !over || !game.played.length
  $('again').textContent = game.watching ? 'Play' : over ? 'Rematch' : 'New game'
  for (const button of $('levels').children) {
    button.setAttribute('aria-pressed', Number(button.dataset.value) === game.level)
  }
  for (const button of $('starters').children) {
    button.setAttribute('aria-pressed', (button.dataset.value === 'you') === game.youStart)
  }
  $('mute').setAttribute('aria-pressed', sound.muted)
}

function saveSettings() {
  store.write('settings', { level: game.level, youStart: game.youStart })
}

$('undo').onclick = undo
$('hint').onclick = hint
$('share').onclick = share
$('replay').onclick = () => replay()
$('again').onclick = () => {
  game.watching = false
  newGame()
}
$('harder').onclick = () => {
  game.level += 1
  saveSettings()
  newGame()
}
$('mute').onclick = () => {
  sound.toggle()
  refresh()
}
$('levels').onclick = ({ target }) => {
  if (!target.dataset.value) return
  game.level = Number(target.dataset.value)
  game.watching = false
  saveSettings()
  newGame()
}
$('starters').onclick = ({ target }) => {
  if (!target.dataset.value) return
  game.youStart = target.dataset.value === 'you'
  game.watching = false
  saveSettings()
  newGame()
}

// Pointing at the board. Press, slide and let go, or just tap. Keys 1 to 7 work too.

let hover = null

function columnAt(event) {
  const box = board.layer.getBoundingClientRect()
  const col = Math.floor((event.clientX - box.left) / box.width * 7)
  return Math.max(0, Math.min(6, col))
}

function aim(col) {
  hover = col
  if (game.turn !== 'you') return
  board.hold(col)
  if (col === null) return
  robot.makeRoom(col)
  if (!brain.job) robot.lookAt(col)
}

board.element.onpointerdown = event => {
  if (event.button !== 0) return
  board.element.setPointerCapture(event.pointerId)
  aim(columnAt(event))
}
board.element.onpointermove = event => aim(columnAt(event))
board.element.onpointerleave = () => aim(null)
board.element.onpointercancel = () => aim(null)
board.element.onpointerup = event => {
  if (event.button !== 0) return
  // Letting go well away from the board means "never mind".
  const box = board.element.getBoundingClientRect()
  const margin = box.height * 0.4
  const inside = event.clientX > box.left - margin && event.clientX < box.right + margin
    && event.clientY > box.top - margin && event.clientY < box.bottom + margin
  if (inside) yourMove(columnAt(event))
  if (event.pointerType !== 'mouse' || !inside) aim(null)
}

// Real buttons over the columns, for keyboards and screen readers.
for (let col = 0; col < 7; col += 1) {
  const button = document.createElement('button')
  button.setAttribute('aria-label', `Column ${col + 1}`)
  button.onfocus = () => { if (button.matches(':focus-visible')) aim(col) }
  // Pointer clicks were handled above; a key press has no click count.
  button.onclick = event => { if (event.detail === 0) yourMove(col) }
  $('columns').append(button)
}
addEventListener('keydown', event => {
  if (event.key >= '1' && event.key <= '7' && !event.metaKey && !event.ctrlKey && !event.altKey) {
    yourMove(Number(event.key) - 1)
  }
})

function begin() {
  const shared = readLink()
  if (!shared) return newGame()
  Object.assign(game, { youStart: shared.youStart, level: shared.level, watching: true })
  replay(shared.played)
}

addEventListener('hashchange', begin)
let before = 0
function frame(at) {
  const seconds = Math.min((at - before) / 1000, 0.1)
  before = at
  robot.draw(seconds)
  board.draw(seconds)
  requestAnimationFrame(frame)
}

board.start()
robot.start()
requestAnimationFrame(frame)
startBrain()
load().then(begin)
