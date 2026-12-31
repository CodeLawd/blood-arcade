// Runs the game: levels, dragging, the night, and what the page says about it.

const MUSEUMS = [
  { goal: 'Drag the guard in. Keep the thief off your diamond!', taunt: 'Easy pickings!' },
  { goal: 'Guards turn their backs. Tap one to change its walk.', taunt: 'I love a turned back.' },
  { goal: 'New: a camera. It never moves and never blinks.', taunt: 'I can wait all night.' },
  { goal: 'New: a locked door. Drop it in a door frame.', taunt: 'Three ways in. Lovely!' },
  { goal: 'The vault. Four doors, three ways in. Good luck, chief!', taunt: 'I never miss a vault.' },
]
const GLOATS = ['Ha! Too slow!', 'Thanks for the rock!', 'I was never here.', 'Do you even lock up?', 'Yoink!']
const SULKS = ['Curses! Every way is blocked!', 'Not one gap? NOT ONE?', 'I want my lawyer.', 'Fine. I will get a job.']
const NAMES = { [GUARD]: 'guard', [CAMERA]: 'camera', [DOOR]: 'locked door' }

// Milliseconds per beat.
const PACE = { plan: 640, ghosts: 330, heist: 380, slow: 900, hurry: 25 }

const $ = id => document.getElementById(id)
const calm = matchMedia('(prefers-reduced-motion: reduce)')
const pick = list => list[Math.floor(Math.random() * list.length)]

const game = {
  level: 0,
  museum: null,
  pieces: [], // the player's layout: { kind, tile, facing, variant, turned }
  mode: 'plan', // intro, plan, ghosts, heist, robbed, won
  picked: null, // a kind chosen by tapping the tray
  held: null, // the piece being dragged
  losses: 0,
  result: null,
  pace: PACE.plan,
  hurry: false,
  dark: 0,
  dawn: 0,
  arrived: 0, // the last beat whose arrivals were handled
  waiting: null, // { time, done } for the show in progress
  best: {}, // fewest pieces the player has won with, by level
  turnedOnce: false,
}

// --- Saved progress ---

function load() {
  try {
    const saved = JSON.parse(localStorage.perfectThief || '{}')
    game.best = saved.best || {}
    game.turnedOnce = saved.turnedOnce || false
    Sound.muted = saved.muted || false
  } catch {
    // Private windows may refuse storage. Progress then lasts until the tab closes.
  }
}

function save() {
  const { best, turnedOnce } = game
  try {
    localStorage.perfectThief = JSON.stringify({ best, turnedOnce, muted: Sound.muted })
  } catch {
    // See load().
  }
}

// --- Setting up ---

function openLevel(level, pieces = []) {
  game.level = level
  game.museum = Rules.museum(level)
  game.pieces = pieces.map((piece, i) => ({ ...piece, variant: i, turned: true }))
  game.losses = 0
  Scene.museum = game.museum
  Scene.trail = null
  Scene.hole = null
  Scene.effects = []
  drawLevels()
  toPlan()
  if (level === 0 && !game.best[0] && !pieces.length) playIntro()
}

function toPlan() {
  game.mode = 'plan'
  game.waiting = null
  game.hurry = false
  game.pace = PACE.plan
  game.dark = 0
  game.dawn = 0
  Scene.night = null
  Scene.heist = null
  Scene.party = false
  Scene.stolen = false
  Scene.time = Math.max(0, Scene.time)
  Scene.lurker = { tile: frontDoor(), mood: 'smug' }
  $('goal').textContent = MUSEUMS[game.level].goal
  showPanel('plan')
  refresh()
  say(MUSEUMS[game.level].taunt, frontDoor(), 2600)
}

// The entrance the thief waits at: the one nearest the bottom.
function frontDoor() {
  return Math.max(...game.museum.entrances)
}

function showPanel(name) {
  for (const id of ['plan', 'watching', 'result']) $(id).hidden = id !== name
}

// Call after any change to the layout.
function refresh() {
  Scene.pieces = game.pieces
  Scene.staff = Rules.watch(game.level, game.pieces)
  Scene.hint = null
  drawTray()
  $('hint').hidden = game.losses < 2
  guideHand()
}

function drawLevels() {
  $('levels').replaceChildren(...MUSEUMS.map((_, level) => {
    const button = document.createElement('button')
    button.textContent = level + 1
    button.setAttribute('aria-label', `Museum ${level + 1}${game.best[level] ? ', won' : ''}`)
    button.className = game.best[level] ? 'won' : ''
    if (level === game.level) button.setAttribute('aria-current', 'true')
    button.onclick = () => { Sound.pick(); openLevel(level) }
    return button
  }))
}

function left(kind) {
  return game.museum.budget[kind] - game.pieces.filter(piece => piece.kind === kind).length
}

function drawTray() {
  const kinds = [GUARD, CAMERA, DOOR].filter(kind => game.museum.budget[kind])
  $('tray').replaceChildren(...kinds.map(kind => {
    const button = document.createElement('button')
    const count = left(kind)
    const badge = document.createElement('b')
    badge.textContent = count
    button.append(portrait(kind, 84), badge)
    button.dataset.kind = kind
    button.disabled = count === 0
    button.className = game.picked === kind ? 'picked' : ''
    button.setAttribute('aria-label', `${NAMES[kind]}, ${count} left`)
    button.onpointerdown = event => {
      event.preventDefault()
      startDrag(event, { kind, tile: null, facing: 0, variant: game.pieces.length, turned: false }, null)
    }
    button.onkeydown = event => {
      if (event.key === 'Enter' || event.key === ' ') { event.preventDefault(); choose(kind) }
    }
    return button
  }))
}

function choose(kind) {
  game.picked = game.picked === kind ? null : kind
  Sound.pick()
  drawTray()
  document.querySelector(`#tray [data-kind="${kind}"]`)?.focus({ preventScroll: true })
}

// A small still picture of a piece, for the tray and for dragging.
function portrait(kind, size, variant = 0) {
  const canvas = document.createElement('canvas')
  canvas.width = canvas.height = size * 2
  const ctx = canvas.getContext('2d')
  ctx.setTransform(size * 1.7, 0, 0, size * 1.7, size, size * (kind === DOOR ? 1.27 : 1.68))
  Art.piece(ctx, kind, { facing: 2, variant })
  return canvas
}

// --- Placing pieces ---

function canEdit() {
  return ['plan', 'robbed', 'won', 'intro'].includes(game.mode)
}

function backToPlan() {
  if (game.mode !== 'plan') toPlan()
}

// The way a fresh piece faces: whichever gives a guard the longest walk, then the most light.
function bestFacing(pieces, index) {
  if (pieces[index].kind === DOOR) return 0
  const worth = facing => {
    const trial = pieces.map((piece, i) => i === index ? { ...piece, facing } : piece)
    const posts = Rules.watch(game.level, trial)[index]
    return new Set(posts.map(post => post.tile)).size * 100 + new Set(posts.flatMap(post => post.lit)).size
  }
  return [2, 1, 3, 0].reduce((best, facing) => worth(facing) > worth(best) ? facing : best)
}

// The layout with `piece` standing on `tile`, or null when that is not allowed.
function layoutWith(piece, tile, index) {
  const pieces = [...game.pieces]
  const at = index ?? pieces.length
  pieces[at] = { ...piece, tile }
  if (tile === null || !Rules.fits(game.level, pieces)) return null
  if (!piece.turned) pieces[at].facing = bestFacing(pieces, at)
  return pieces
}

function startDrag(event, piece, index) {
  if (!canEdit() || game.held) return
  if (index === null && left(piece.kind) === 0) return
  if (index === null) backToPlan()
  hideHand()
  game.held = {
    piece, index, pointer: event.pointerId, touch: event.pointerType !== 'mouse',
    x: event.clientX, y: event.clientY, moved: false, picture: null, layout: null,
  }
}

addEventListener('pointermove', event => {
  const { held } = game
  if (!held || event.pointerId !== held.pointer) return
  if (!held.moved) {
    if (Math.hypot(event.clientX - held.x, event.clientY - held.y) < 7) return
    held.moved = true
    backToPlan()
    hideHand()
    game.picked = null
    held.size = Math.max(60, Scene.size * 1.1)
    held.picture = portrait(held.piece.kind, held.size, held.piece.variant)
    held.picture.className = 'held'
    held.picture.style.width = `${held.size}px`
    document.body.append(held.picture)
    Scene.hint = null
    Sound.pick()
  }
  // On touch screens the piece floats above the finger, and that is where it lands.
  const y = event.clientY - (held.touch ? 44 : 0)
  held.picture.style.left = `${event.clientX - held.size / 2}px`
  held.picture.style.top = `${y - held.size * .62}px`

  const tile = Scene.tileAt(event.clientX, y)
  if (Scene.drag && Scene.drag.tile === tile) return
  held.layout = layoutWith(held.piece, tile, held.index)
  const others = game.pieces.filter((_, i) => i !== held.index)
  Scene.pieces = held.layout || others
  Scene.staff = Rules.watch(game.level, Scene.pieces)
  Scene.drag = {
    kind: held.piece.kind, tile, ok: !!held.layout,
    index: held.layout ? held.index ?? held.layout.length - 1 : null,
  }
})

addEventListener('pointerup', event => {
  const { held } = game
  if (!held || event.pointerId !== held.pointer) return
  const offBoard = !Scene.drag || Scene.drag.tile === null
  endDrag()
  if (!held.moved) {
    if (held.index === null) choose(held.piece.kind)
    else turn(held.index)
  } else if (held.layout) {
    settle(held.layout, held.index ?? held.layout.length - 1)
  } else if (held.index !== null && offBoard) {
    remove(held.index)
  } else {
    Sound.refuse()
    refresh()
  }
})

addEventListener('pointercancel', () => {
  if (!game.held) return
  endDrag()
  refresh()
})

function endDrag() {
  game.held.picture?.remove()
  game.held = null
  Scene.drag = null
}

function settle(pieces, index) {
  game.pieces = pieces
  if (left(pieces[index].kind) === 0) game.picked = null
  Sound.place()
  Scene.ring(pieces[index].tile)
  refresh()
}

function turn(index) {
  const piece = game.pieces[index]
  if (piece.kind === DOOR) return
  backToPlan()
  game.pieces = game.pieces.map((other, i) =>
    i === index ? { ...other, facing: (other.facing + 1) % 4, turned: true } : other)
  Scene.time = 0
  game.turnedOnce = true
  save()
  Sound.turn()
  Scene.ring(piece.tile, '#ffd23f')
  refresh()
}

function remove(index) {
  backToPlan()
  game.pieces = game.pieces.filter((_, i) => i !== index)
  Sound.refuse()
  refresh()
}

// Puts the chosen kind of piece on a tile.
function drop(kind, tile) {
  const piece = { kind, tile, facing: 0, variant: game.pieces.length, turned: false }
  const layout = left(kind) > 0 && layoutWith(piece, tile, null)
  if (layout) settle(layout, layout.length - 1)
  else Sound.refuse()
}

$('board').addEventListener('pointerdown', event => {
  Scene.cursor = null
  if (game.mode === 'ghosts' || game.mode === 'heist') return skip()
  const index = Scene.pieceAt(event.clientX, event.clientY)
  if (index >= 0) return startDrag(event, game.pieces[index], index)
  backToPlan()
  const tile = Scene.tileAt(event.clientX, event.clientY)
  if (game.picked && tile !== null) drop(game.picked, tile)
})

// The board by keyboard: arrows move, Enter turns or places, Delete removes.
$('board').addEventListener('keydown', event => {
  if (!canEdit()) return
  const { width, height } = game.museum
  const now = Scene.cursor ?? game.museum.diamond
  const x = now % width
  const y = Math.floor(now / width)
  const moves = {
    ArrowUp: y > 0 && now - width,
    ArrowRight: x < width - 1 && now + 1,
    ArrowDown: y < height - 1 && now + width,
    ArrowLeft: x > 0 && now - 1,
  }
  const index = game.pieces.findIndex(piece => piece.tile === now)
  if (event.key in moves) {
    if (moves[event.key] !== false) Scene.cursor = moves[event.key]
  } else if (event.key === 'Enter' || event.key === ' ') {
    if (index >= 0) turn(index)
    else {
      backToPlan()
      const kind = game.picked ?? [GUARD, CAMERA, DOOR].find(kind => left(kind) > 0)
      if (kind) drop(kind, now)
    }
  } else if (event.key === 'Delete' || event.key === 'Backspace') {
    if (index >= 0) remove(index)
  } else {
    return
  }
  event.preventDefault()
})

$('board').addEventListener('blur', () => { Scene.cursor = null })

// --- Small helpers on screen: the thief's speech and the pointing hand ---

let bubbleTimer = 0

function say(text, tile, life) {
  const bubble = $('bubble')
  clearTimeout(bubbleTimer)
  bubble.textContent = text
  // Lay the board out first, so the bubble lands above the right tile.
  Scene.draw()
  const stage = $('stage').getBoundingClientRect()
  const point = Scene.pagePoint(tile)
  const half = bubble.offsetWidth / 2
  const middle = point.x - stage.left
  const x = Math.max(half + 4, Math.min(stage.width - half - 4, middle))
  bubble.style.left = `${x}px`
  bubble.style.top = `${Math.max(bubble.offsetHeight, point.y - stage.top - Scene.size * .62)}px`
  bubble.style.setProperty('--tail', `${middle - x}px`)
  bubble.classList.add('on')
  if (life) bubbleTimer = setTimeout(hush, life)
}

function hush() {
  $('bubble').classList.remove('on')
}

let handMotion = null

function hideHand() {
  handMotion?.cancel()
  handMotion = null
}

// Shows a first-time player what to do: drag from the tray, then tap to turn.
function guideHand() {
  hideHand()
  if (game.mode !== 'plan') return
  const { level, pieces } = game
  const first = level === 0 && !pieces.length && !game.best[0]
  const turning = level === 1 && pieces.length === 1 && !game.turnedOnce
  if (!first && !turning) return
  Scene.draw()
  const goal = Scene.pagePoint(first ? 17 : pieces[0].tile)
  const icon = $('tray').firstChild.getBoundingClientRect()
  const from = first ? { x: icon.left + icon.width / 2, y: icon.top + icon.height / 2 } : goal
  const place = ({ x, y }, scale) => `translate(${x - 18}px, ${y - 6}px) scale(${scale})`
  const steps = first
    ? [
      { opacity: 0, transform: place(from, 1.2) },
      { opacity: 1, transform: place(from, .95), offset: .2 },
      { opacity: 1, transform: place(goal, .95), offset: .75 },
      { opacity: 0, transform: place(goal, 1.2) },
    ]
    : [
      { opacity: 1, transform: place(from, 1.25) },
      { opacity: 1, transform: place(from, .9), offset: .3 },
      { opacity: 1, transform: place(from, 1.25), offset: .6 },
      { opacity: 1, transform: place(from, 1.25) },
    ]
  handMotion = $('hand').animate(steps, { duration: first ? 2200 : 1100, iterations: Infinity, easing: 'ease-in-out' })
}

$('hint').onclick = () => {
  const missing = Rules.answer(game.level).find(want => !game.pieces.some(piece =>
    piece.kind === want.kind && piece.tile === want.tile && (piece.facing === want.facing || piece.kind === DOOR)))
  Scene.hint = missing || null
  Sound.pick()
}

// --- The night ---

// Waits until the show reaches a time. Starting another show forgets this one.
function until(time) {
  return new Promise(done => { game.waiting = { time, done } })
}

function startShow(mode, pace) {
  game.mode = mode
  game.pace = pace
  game.hurry = false
  game.arrived = -1
  Scene.time = -1
  Scene.effects = []
  hideHand()
  hush()
}

function skip() {
  game.hurry = true
}

async function runNight() {
  if (!canEdit()) return
  backToPlan()
  game.picked = null
  const result = Rules.night(game.level, game.pieces)
  const { secure, route, reached } = result
  game.result = result
  startShow('ghosts', PACE.ghosts)
  game.dark = 1
  Object.assign(Scene, { night: game.result, lurker: null, trail: null, hole: null, hint: null })
  $('goal').textContent = 'Ghost thieves try every route at once…'
  $('count').textContent = 0
  $('count-word').textContent = 'ghosts caught'
  showPanel('watching')
  Sound.nightfall()

  // Every situation is found by the last reached beat. One more loop shows them all repeating.
  const deepest = reached.reduce((most, move) => Math.max(most, move.beat), 0)
  await until(secure ? deepest + BEATS : route.length - 1.2)
  if (secure) return win()

  Sound.alarm()
  Scene.shout(route.at(-1).tile, 'One got out!', 1.3)
  game.hurry = false
  game.pace = 1e9
  setTimeout(() => { if (game.mode === 'ghosts' && game.result === result) runHeist() }, 1100)
}

// The real thief walks the shortest way out that the search found.
async function runHeist() {
  const { route } = game.result
  const slip = route.findIndex(step => step.seen)
  startShow('heist', PACE.heist)
  Object.assign(Scene, { night: null, heist: { route }, trail: route, hole: null, lurker: null, stolen: false })
  game.slip = slip
  game.grab = route.findIndex(step => step.loot)
  $('goal').textContent = 'So the thief goes that way…'
  $('count').textContent = ''
  $('count-word').textContent = ''
  showPanel('watching')
  await until(route.length)
  lose()
}

function lose() {
  const { route } = game.result
  const exit = route.at(-1).tile
  game.mode = 'robbed'
  game.pace = PACE.plan
  game.losses++
  game.dark = .45
  Object.assign(Scene, {
    heist: null, stolen: true, time: 0,
    hole: game.slip >= 0 ? route[game.slip].tile : null,
    lurker: { tile: exit, mood: 'smug', loot: true },
  })
  Sound.laugh()
  say(pick(GLOATS), exit)
  $('goal').textContent = 'Follow the footprints. Where is the gap?'
  $('result-title').textContent = 'Robbed!'
  $('result-text').textContent = !game.pieces.length
    ? 'Nobody was on duty!'
    : game.slip >= 0
      ? 'It slipped through the red ring while nobody was looking.'
      : 'Nobody ever watches that way.'
  $('next').textContent = 'Fix it'
  $('next').onclick = () => { Sound.pick(); toPlan() }
  $('again').hidden = false
  $('again').textContent = 'Watch again'
  $('again').onclick = runHeist
  $('share').hidden = true
  showPanel('result')
}

function win() {
  const { level, pieces, museum: { fewest } } = game
  const last = level === MUSEUMS.length - 1
  const spare = pieces.length > fewest
  game.mode = 'won'
  game.pace = PACE.plan
  game.hurry = false
  game.dark = 0
  game.dawn = 1
  for (const move of Scene.night.reached) if (!move.loot) Scene.pop(move.tile)
  Object.assign(Scene, { night: null, party: true, time: 0, lurker: { tile: frontDoor(), mood: 'sad' } })
  if (!calm.matches) Scene.confetti()
  game.best[level] = Math.min(pieces.length, game.best[level] ?? Infinity)
  save()
  drawLevels()
  Sound.win()
  say(pick(SULKS), frontDoor())
  $('goal').textContent = 'Morning! The diamond is still here.'
  $('result-title').textContent = 'Unrobbable!'
  $('result-text').textContent = `Every route was tried and none works. ${spare
    ? `You used ${pieces.length}. Can you do it with ${pieces.length - 1}?`
    : 'And nobody can do it with fewer!'}`
  $('next').textContent = last ? 'Share my museum' : 'Next museum'
  $('next').onclick = last ? share : () => { Sound.pick(); openLevel(level + 1) }
  $('again').hidden = !spare
  $('again').textContent = 'Use fewer'
  $('again').onclick = () => { Sound.pick(); toPlan() }
  $('share').hidden = last
  $('share').textContent = 'Share my museum'
  showPanel('result')
}

// Before the first museum, the thief shows why you are needed.
async function playIntro() {
  game.result = Rules.night(0, [])
  const { route } = game.result
  startShow('intro', 300)
  Object.assign(Scene, { heist: { route }, lurker: null })
  game.slip = -1
  game.grab = route.findIndex(step => step.loot)
  $('goal').textContent = 'This thief loves your diamond…'
  await until(route.length)
  Object.assign(Scene, { heist: null, stolen: true, lurker: { tile: frontDoor(), mood: 'smug', loot: true } })
  Sound.laugh()
  say('Too easy!', frontDoor())
  await until(route.length + 5)
  toPlan()
}

// Handles everyone reaching their place on `beat`: bursts, chimes and shouts.
function arrive(beat) {
  if (game.mode === 'ghosts') {
    const caught = game.result.caught.filter(move => move.beat === beat)
    for (const move of caught) Scene.pop(move.tile)
    if (caught.length) {
      const count = Number($('count').textContent) + caught.length
      $('count').textContent = count
      $('count-word').textContent = count === 1 ? 'ghost caught' : 'ghosts caught'
      if (!game.hurry) Sound.zap(count)
    }
    if (!game.hurry && game.pace < 1e6) Sound.tiptoe(beat)
  } else if (Scene.heist) {
    const step = game.result.route[beat]
    if (!step) return
    if (!game.hurry) Sound.tiptoe(beat)
    if (beat === game.grab) {
      Sound.loot()
      Scene.ring(step.tile)
    }
    if (beat === game.slip) {
      Sound.blink()
      Scene.shout(step.tile, 'Nobody looking!', 1.6)
    }
    // Slow down around the moment that matters.
    if (game.mode === 'heist') {
      game.pace = game.slip >= 0 && Math.abs(beat + .5 - game.slip) < 1 ? PACE.slow : PACE.heist
    }
  }
}

// --- Sharing ---

const DIRECTIONS = 'urdl'
const LETTERS = { [GUARD]: 'g', [CAMERA]: 'c', [DOOR]: 'd' }

// A layout as a link ending, such as #2-g0d-g4d: museum 2, a guard on tile 0 walking down, ...
function linkCode() {
  const parts = game.pieces.map(({ kind, tile, facing }) => LETTERS[kind] + tile + DIRECTIONS[facing])
  return '#' + [game.level + 1, ...parts].join('-')
}

// Reads a link back, or gives null if it is not a legal layout.
function readLink(hash) {
  const [number, ...parts] = hash.slice(1).split('-')
  const level = Number(number) - 1
  if (!/^\d$/.test(number) || !MUSEUMS[level] || !parts.length) return null
  const pieces = parts.map(part => {
    const [, letter, tile, direction] = part.match(/^([gcd])(\d{1,2})([urdl])$/) || []
    const kind = Number(Object.keys(LETTERS).find(key => LETTERS[key] === letter))
    return { kind, tile: Number(tile), facing: DIRECTIONS.indexOf(direction) }
  })
  return Rules.fits(level, pieces) ? { level, pieces } : null
}

// "2 guards and 1 camera"
function describe(pieces) {
  const parts = [GUARD, CAMERA, DOOR].flatMap(kind => {
    const count = pieces.filter(piece => piece.kind === kind).length
    return count ? [`${count} ${NAMES[kind]}${count > 1 ? 's' : ''}`] : []
  })
  return parts.length > 1 ? `${parts.slice(0, -1).join(', ')} and ${parts.at(-1)}` : parts[0]
}

function dare(pieces, fewest) {
  return pieces.length > fewest ? `Can you do it with ${pieces.length - 1}?` : 'Nobody can use fewer. Can you match it?'
}

async function share(event) {
  const button = event.currentTarget
  const label = button.textContent
  const text = `My museum beat the perfect thief with ${describe(game.pieces)}. ${dare(game.pieces, game.museum.fewest)}`
  const url = location.href.split('#')[0] + linkCode()
  try {
    if (navigator.share && matchMedia('(pointer: coarse)').matches) return await navigator.share({ text, url })
    await navigator.clipboard.writeText(`${text}\n${url}`)
    button.textContent = 'Link copied!'
    setTimeout(() => { button.textContent = label }, 2200)
  } catch (error) {
    if (error.name !== 'AbortError') prompt('Copy this and send it to a friend:', `${text} ${url}`)
  }
}

$('share').onclick = share

// Opens a friend's museum if the address carries one.
function openLink() {
  const link = readLink(location.hash)
  if (!link) return false
  history.replaceState(null, '', location.href.split('#')[0])
  openLevel(link.level)
  if (game.mode === 'intro') toPlan()
  const works = Rules.night(link.level, link.pieces).secure
  $('challenge-title').textContent = works
    ? `A friend beat the perfect thief with ${describe(link.pieces)}.`
    : 'A friend needs help. Their museum leaks!'
  $('challenge-text').textContent = works ? dare(link.pieces, game.museum.fewest) : 'Can you stop the thief?'
  const ctx = $('challenge-thief').getContext('2d')
  ctx.setTransform(190, 0, 0, 190, 120, 180)
  ctx.clearRect(-2, -2, 4, 4)
  Art.thief(ctx, { mood: works ? 'sad' : 'smug', time: .4 })
  $('accept').onclick = () => $('challenge').close()
  $('peek').onclick = () => { $('challenge').close(); openLevel(link.level, link.pieces); if (game.mode === 'intro') toPlan() }
  $('challenge').showModal()
  return true
}

addEventListener('hashchange', openLink)

// --- Buttons and the frame loop ---

const SPEAKER = {
  on: '<path d="M4 9v6h4l5 4V5L8 9z" fill="currentColor"/><path d="M16 9q3 3 0 6M18.5 6.5q6 5.5 0 11"/>',
  off: '<path d="M4 9v6h4l5 4V5L8 9z" fill="currentColor"/><path d="m16 9.5 5 5m0-5-5 5"/>',
}
const HAND = '<path d="M20 27V9a4 4 0 0 1 8 0v13l12 3q4 1 3.500 6L42 42q-1 6-7 6H26q-4 0-6-3L11 32q-1-5 5-4z" ' +
  'fill="#fff" stroke="#1b1436" stroke-width="3" stroke-linejoin="round"/>'

function drawMute() {
  $('mute').innerHTML = `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"
    stroke-linecap="round" stroke-linejoin="round">${Sound.muted ? SPEAKER.off : SPEAKER.on}</svg>`
  $('mute').setAttribute('aria-pressed', Sound.muted)
}

$('mute').onclick = () => {
  Sound.muted = !Sound.muted
  save()
  drawMute()
  Sound.pick()
}
$('night').onclick = runNight
$('skip').onclick = skip
addEventListener('resize', () => { hush(); guideHand() })

let before = 0

function frame(now) {
  const passed = Math.min(100, now - before)
  before = now
  Scene.seconds += passed / 1000
  Scene.time += passed / (game.hurry && game.pace < 1e6 ? PACE.hurry : game.pace)
  Scene.dark += (game.dark - Scene.dark) * Math.min(1, passed / 220)
  Scene.dawn += (game.dawn - Scene.dawn) * Math.min(1, passed / 350)

  const reached = Math.floor(Scene.time + 1 - GLIDE)
  while (game.arrived < reached) arrive(++game.arrived)
  if (game.waiting && Scene.time >= game.waiting.time) {
    const { done } = game.waiting
    game.waiting = null
    done()
  }
  Scene.draw()
  requestAnimationFrame(frame)
}

Rules.load().then(() => {
  load()
  Scene.canvas = $('board')
  Scene.ctx = $('board').getContext('2d')
  $('hand').innerHTML = `<svg viewBox="0 0 56 56">${HAND}</svg>`
  drawMute()
  if (!openLink()) {
    const next = MUSEUMS.findIndex((_, level) => !game.best[level])
    openLevel(Math.max(0, next))
  }
  requestAnimationFrame(frame)
})
