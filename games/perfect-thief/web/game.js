// Runs the game: input, heists, and what the page says about them.

const PLACES = [
  {
    name: 'The Corner Museum', gem: '#7df3ff', loot: 'Blue Moon diamond',
    goal: 'Steal the diamond, then get back out. Red tiles light up next!',
    wall: '#3aa39b', front: '#1d6a70', floor: ['#3b3270', '#332b63'],
  },
  {
    name: 'The Palm House', gem: '#ff9ec0', loot: 'Pink Orchid diamond',
    goal: 'Hide in a plant. No torch can see you there.',
    wall: '#79a94e', front: '#3f6b3c', floor: ['#2d5250', '#274846'],
  },
  {
    name: 'The Old Castle', gem: '#ff6b6b', loot: 'Dragon Heart diamond',
    goal: 'The diamond is locked away. Find the key first.',
    wall: '#8b8fae', front: '#555a7c', floor: ['#543a45', '#4a323d'],
  },
  {
    name: 'The Midnight Bank', gem: '#ffd23f', loot: 'Gold Rush diamond',
    goal: 'Press the button to cut the power. It comes back after 9 steps!',
    wall: '#4a7bc8', front: '#2b4a86', floor: ['#2c2f55', '#25284a'],
  },
  {
    name: 'The Lost Pyramid', gem: '#b38cff', loot: 'Pharaoh diamond',
    goal: 'Grab the frying pan. It is good for one bonk.',
    wall: '#e0aa4e', front: '#a06a2c', floor: ['#5d4034', '#52382e'],
  },
  {
    name: 'The Sky Vault', gem: '#7dffb8', loot: 'Northern Light diamond',
    goal: 'Taking the diamond wakes the guards. Leave by the other door!',
    wall: '#c0569b', front: '#74306f', floor: ['#2e2a63', '#272356'],
  },
]

const GLIDE = 170 // milliseconds per step
const HOLD = 260 // how long to hold a direction before running
const LETTERS = 'urdlw' // one per choice, for links
const KEYS = {
  ArrowUp: 0, ArrowRight: 1, ArrowDown: 2, ArrowLeft: 3, w: 0, d: 1, s: 2, a: 3, ' ': WAIT,
}

const $ = id => document.getElementById(id)
const calm = matchMedia('(prefers-reduced-motion: reduce)')

const game = {
  level: 0,
  mode: 'play', // play, caught, away, show
  moments: [], // everything since the start: { thief, look, cold }
  steps: [], // the choices that led here
  queued: null, // a choice made while the last step was still playing
  held: null, // { choice, since } while a direction is held
  outcome: FINE,
  caughtAt: 0,
  perfect: [], // a shortest heist, from the search
  finished: null, // the choices of the last finished heist
  auto: null, // choices still to play while watching a perfect heist
  rival: null, // tiles of a friend's run
  best: {}, // fewest steps, by level
}

// --- Saved progress ---

function load() {
  try {
    const saved = JSON.parse(localStorage.perfectThief2 || '{}')
    game.best = saved.best || {}
    Sound.muted = saved.muted || false
  } catch {
    // Private windows may refuse storage. Progress then lasts until the tab closes.
  }
}

function save() {
  try {
    localStorage.perfectThief2 = JSON.stringify({ best: game.best, muted: Sound.muted })
  } catch {
    // See load().
  }
}

// --- Heists ---

function openLevel(level, rival = null) {
  game.level = level
  game.rival = rival
  game.finished = null
  Scene.place = Rules.place(level)
  Scene.theme = PLACES[level]
  game.perfect = Rules.advise(level, Rules.start(level))
  $('where').textContent = `Heist ${level + 1}: ${PLACES[level].name}`
  $('card').firstChild.textContent = `Heist ${level + 1}`
  $('card').lastChild.textContent = PLACES[level].name
  $('card').animate(
    [{ opacity: 1 }, { opacity: 1, offset: .7 }, { opacity: 0 }], { duration: 1500 })
  restart()
}

function restart() {
  game.mode = 'play'
  game.moments = [moment(Rules.start(game.level), {})]
  game.steps = []
  game.auto = null
  game.queued = null
  game.held = null
  Scene.effects = []
  Scene.leaving = 0
  Scene.alarm = 0
  Scene.flip = false
  show(game.moments[0], game.moments[0])
  Scene.glide = 1
  settle()
  drawLevels()
}

// A thief and everything the page needs to draw around it. `cold` remembers where guards fell.
function moment(thief, cold) {
  return { thief, cold, look: Rules.look(game.level, thief) }
}

function show(from, to) {
  Object.assign(Scene, { from, to, glide: 0, mood: 'sneak', spotter: -1, trail: [] })
}

function here() {
  return game.moments.at(-1)
}

// Takes one step, or explains why not.
function step(choice) {
  if (game.mode !== 'play' && game.mode !== 'show') return
  if (Scene.glide < 1) {
    game.queued = choice
    return
  }
  const before = here()
  const { outcome, by, thief } = Rules.step(game.level, before.thief, choice)
  if (outcome === BLOCKED) return Sound.refuse()

  const was = read(before.thief)
  const now = read(thief)
  const cold = { ...before.cold }
  Scene.place.kinds.forEach((_, i) => {
    if ((now.cold & ~was.cold) >> i & 1) cold[i] = now.tile
  })
  const after = moment(thief, cold)
  game.moments.push(after)
  game.steps.push(choice)
  game.outcome = outcome
  game.by = by
  show(before, after)
  moveRival()
  Sound.step(game.steps.length, now.loot)
}

function moveRival() {
  const { rival, steps, mode } = game
  const tile = i => rival[Math.min(i, rival.length - 1)]
  Scene.rival = rival && mode !== 'show' && steps.length < rival.length + 1
    ? { from: tile(Math.max(0, steps.length - 1)), to: tile(steps.length) }
    : null
}

// Runs when a step has finished playing.
function arrive() {
  const was = read(game.moments.at(-2).thief)
  const now = read(here().thief)
  const mark = Scene.place.marks[now.tile]

  if (now.cold !== was.cold) {
    Sound.bonk()
    Scene.shout(now.tile, 'BONK!', '#ffb01f')
    Scene.burst(now.tile)
    if (!calm.matches) Scene.shake = Scene.seconds + .25
  }
  if (game.outcome === CAUGHT) return caught()
  if (now.loot && !was.loot) {
    Sound.loot()
    Scene.burst(now.tile, PLACES[game.level].gem)
    Scene.shout(now.tile, 'GOT IT!', '#1fa866')
  }
  if ((now.key && !was.key) || (now.pan && !was.pan)) {
    Sound.item()
    Scene.burst(now.tile)
  }
  if (mark === 'B' && was.tile !== now.tile) {
    Sound.power(false)
    Scene.shout(now.tile, 'Lights out!', '#5a4bd6')
  }
  if (was.outage === 1 && !now.outage) Sound.power(true)
  if (mark === 'P' && was.tile !== now.tile) Sound.rustle()
  if (game.outcome === AWAY) return away()
  settle()
}

// Brings the page up to date with where the thief now stands.
function settle() {
  const { thief } = here()
  const now = read(thief)
  showPanel(game.mode)
  $('steps').textContent = game.steps.length
  $('rewind').disabled = !game.steps.length
  $('goal').textContent = game.mode === 'show'
    ? 'This is a perfect heist. Nobody can do it in fewer steps.'
    : now.loot ? 'You have it! Now get out!' : PLACES[game.level].goal
  $('bag').replaceChildren(...['key', 'pan'].filter(item => now[item]).map(portrait))
  moveRival()
  findDanger(thief)
}

// Asks the rules what the next beat holds, so the player never has to guess.
function findDanger(thief) {
  const tiles = new Set()
  const steps = new Set()
  if (game.mode === 'play') {
    const { width } = Scene.place
    const stride = [-width, 1, width, -1]
    for (const post of Rules.look(game.level, thief, true)) {
      if (!post.awake) continue
      for (let i = 0; i <= post.reach; i++) tiles.add(post.tile + stride[post.facing] * i)
    }
    for (let choice = 0; choice <= WAIT; choice++) {
      const next = Rules.step(game.level, thief, choice)
      if (next.outcome === CAUGHT) steps.add(next.thief[0])
    }
  }
  Scene.danger = { tiles, steps }
}

function caught() {
  const kind = Scene.place.kinds[game.by]
  const tile = here().thief[0]
  game.mode = 'caught'
  game.held = null
  game.queued = null
  game.caughtAt = performance.now()
  Object.assign(Scene, { mood: 'sad', spotter: game.by, danger: { tiles: new Set(), steps: new Set() } })
  Scene.shout(kind ? here().look[game.by].tile : tile, kind === CAMERA ? 'Smile!' : kind ? 'HEY!' : 'ZAP!')
  if (!calm.matches) Scene.shake = Scene.seconds + .3
  Sound.caught()
  $('goal').textContent = 'So close. Nobody saw that, right?'
  $('caught-title').textContent = kind === CAMERA ? 'Caught on camera!' : kind ? 'Busted!' : 'Laser!'
  showPanel('caught')
}

function away() {
  const { level, steps, perfect } = game
  if (game.mode === 'show') {
    game.auto = null
  } else {
    game.finished = [...steps]
    game.best[level] = Math.min(steps.length, game.best[level] ?? Infinity)
    save()
  }
  const count = game.finished ? game.finished.length : steps.length
  const spare = count - perfect.length
  game.mode = 'away'
  Scene.danger = { tiles: new Set(), steps: new Set() }
  Scene.rival = null
  Scene.mood = 'smug'
  Scene.leaving = .01
  if (!calm.matches) Scene.confetti()
  Sound.win()
  drawLevels()
  $('goal').textContent = `The ${PLACES[level].loot} is yours!`
  $('away-title').textContent = spare ? 'You got away!' : 'The perfect heist!'
  const race = game.rival && game.finished ? raceResult(count) : ''
  $('away-text').textContent = race + (spare
    ? `${count} steps. A perfect thief needs ${perfect.length}.`
    : `${count} steps. Nobody can do it in fewer.`)
  const last = level === PLACES.length - 1
  $('next').textContent = last ? 'Share my heist' : 'Next heist'
  $('next').onclick = last ? share : () => { Sound.pick(); openLevel(level + 1) }
  $('share').hidden = last
  $('watch').hidden = !spare
  showPanel('away')
}

function raceResult(count) {
  const theirs = game.rival.length - 1
  if (count === theirs) return 'You tied your friend! '
  return count < theirs ? 'You beat your friend! ' : `Your friend did it in ${theirs}. `
}

function rewind() {
  if (!['play', 'caught'].includes(game.mode) || !game.steps.length) return
  const undone = game.moments.pop()
  game.steps.pop()
  game.mode = 'play'
  game.outcome = FINE
  game.queued = null
  Scene.effects = []
  show(undone, here())
  Scene.glide = 1
  Sound.rewind()
  settle()
}

function hint() {
  if (game.mode !== 'play' || Scene.glide < 1) return
  const way = Rules.advise(game.level, here().thief)
  Sound.pick()
  if (!way) {
    $('goal').textContent = 'Every way out from here fails. Rewind a little!'
    return
  }
  let { thief } = here()
  Scene.trail = way.slice(0, 5).map(choice => {
    thief = Rules.step(game.level, thief, choice).thief
    return thief[0]
  })
  $('goal').textContent = way[0] === WAIT ? 'Wait a moment, then follow the dots.' : 'Follow the dots.'
}

function watchPerfect() {
  restart()
  game.mode = 'show'
  game.auto = [...game.perfect]
  settle()
}

// --- What the page shows ---

function showPanel(name) {
  for (const id of ['play', 'caught', 'away', 'show']) $(id).hidden = id !== name
}

function drawLevels() {
  $('levels').replaceChildren(...PLACES.map((place, level) => {
    const button = document.createElement('button')
    button.textContent = level + 1
    button.setAttribute('aria-label', `Heist ${level + 1}, ${place.name}${game.best[level] ? ', done' : ''}`)
    button.className = game.best[level] ? 'won' : ''
    if (level === game.level) button.setAttribute('aria-current', 'true')
    button.onclick = () => { Sound.pick(); openLevel(level) }
    return button
  }))
}

// A small picture of something in the bag.
function portrait(item) {
  const canvas = document.createElement('canvas')
  canvas.width = canvas.height = 68
  const ctx = canvas.getContext('2d')
  ctx.setTransform(90, 0, 0, 90, 34, 66)
  Art[item](ctx)
  return canvas
}

// --- Input ---

// Pressing a direction steps at once. Holding it runs, but never into danger.
function press(choice) {
  if (game.mode === 'caught') {
    // Ignore keys still down from the step that went wrong.
    if (performance.now() - game.caughtAt > 450) rewind()
    return
  }
  game.held = { choice, since: performance.now() }
  step(choice)
}

function release() {
  game.held = null
}

function keepRunning() {
  const { held } = game
  if (game.mode !== 'play' || !held || performance.now() - held.since < HOLD) return
  const next = Rules.step(game.level, here().thief, held.choice)
  if (next.outcome === FINE || next.outcome === AWAY) step(held.choice)
}

addEventListener('keydown', event => {
  if ($('challenge').open || event.ctrlKey || event.metaKey || event.altKey) return
  const key = event.key.length === 1 ? event.key.toLowerCase() : event.key
  const onButton = event.target.closest?.('button')
  if (key in KEYS && !(key === ' ' && onButton)) {
    event.preventDefault()
    if (!event.repeat) press(KEYS[key])
  } else if (key === 'z' || key === 'Backspace') rewind()
  else if (key === 'h') hint()
  else if (key === 'r') restart()
})
addEventListener('keyup', event => {
  const key = event.key.length === 1 ? event.key.toLowerCase() : event.key
  if (game.held && KEYS[key] === game.held.choice) release()
})
addEventListener('blur', release)

// Swipe to step and keep the finger down to run. Tap beside the thief to step, on it to wait.
let touch = null

$('board').addEventListener('pointerdown', event => {
  touch = { x: event.clientX, y: event.clientY, swiped: false }
  $('board').setPointerCapture(event.pointerId)
})

$('board').addEventListener('pointermove', event => {
  if (!touch) return
  const dx = event.clientX - touch.x
  const dy = event.clientY - touch.y
  if (Math.hypot(dx, dy) < 24) return
  const choice = direction(dx, dy)
  touch = { x: event.clientX, y: event.clientY, swiped: true }
  if (game.held?.choice !== choice) press(choice)
})

$('board').addEventListener('pointerup', event => {
  if (touch && !touch.swiped) {
    const { x, y } = Scene.pagePoint(here().thief[0])
    const dx = event.clientX - x
    const dy = event.clientY - y
    press(Math.hypot(dx, dy) < Scene.size * .55 ? WAIT : direction(dx, dy))
  }
  touch = null
  release()
})
$('board').addEventListener('pointercancel', () => { touch = null; release() })

function direction(dx, dy) {
  if (Math.abs(dx) > Math.abs(dy)) return dx > 0 ? 1 : 3
  return dy > 0 ? 2 : 0
}

// --- Sharing ---

// Reads a link such as #2-urrdw: a heist and the friend's steps. Gives null unless they really work.
function readLink(hash) {
  const [, number, letters] = hash.match(/^#([1-9])-([urdlw]{1,400})$/) || []
  const level = Number(number) - 1
  if (!PLACES[level]) return null
  let thief = Rules.start(level)
  const tiles = [thief[0]]
  for (const [i, letter] of [...letters].entries()) {
    const next = Rules.step(level, thief, LETTERS.indexOf(letter))
    if (next.outcome === AWAY) return i === letters.length - 1 ? { level, tiles: [...tiles, next.thief[0]] } : null
    if (next.outcome !== FINE) return null
    thief = next.thief
    tiles.push(thief[0])
  }
  return null
}

async function share(event) {
  const button = event.currentTarget
  const label = button.textContent
  const run = game.finished || game.perfect
  const spare = run.length - game.perfect.length
  const dare = spare ? `Can you do it in ${run.length - 1}?` : 'Nobody can do it in fewer. Can you match me?'
  const text = `I stole the ${PLACES[game.level].loot} in ${run.length} steps. ${dare}`
  const url = `${location.href.split('#')[0]}#${game.level + 1}-${run.map(choice => LETTERS[choice]).join('')}`
  try {
    if (navigator.share && matchMedia('(pointer: coarse)').matches) return await navigator.share({ text, url })
    await navigator.clipboard.writeText(`${text}\n${url}`)
    button.textContent = 'Link copied!'
    setTimeout(() => { button.textContent = label }, 2200)
  } catch (error) {
    if (error.name !== 'AbortError') prompt('Copy this and send it to a friend:', `${text} ${url}`)
  }
}

// Opens a friend's heist if the address carries one. Their ghost then runs beside you.
function openLink() {
  const link = readLink(location.hash)
  if (!link) return false
  history.replaceState(null, '', location.href.split('#')[0])
  openLevel(link.level, link.tiles)
  const count = link.tiles.length - 1
  $('challenge-title').textContent = `A friend stole the ${PLACES[link.level].loot} in ${count} steps.`
  $('challenge-text').textContent = 'Their ghost will run beside you. Can you beat it?'
  const ctx = $('challenge-thief').getContext('2d')
  ctx.setTransform(190, 0, 0, 190, 120, 180)
  ctx.clearRect(-2, -2, 4, 4)
  Art.thief(ctx, { mood: 'smug', loot: PLACES[link.level].gem, time: .4 })
  $('accept').onclick = () => $('challenge').close()
  $('challenge').showModal()
  return true
}

addEventListener('hashchange', openLink)

// --- Buttons and the frame loop ---

const SPEAKER = {
  on: '<path d="M4 9v6h4l5 4V5L8 9z" fill="currentColor"/><path d="M16 9q3 3 0 6M18.5 6.5q6 5.5 0 11"/>',
  off: '<path d="M4 9v6h4l5 4V5L8 9z" fill="currentColor"/><path d="m16 9.5 5 5m0-5-5 5"/>',
}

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
if (matchMedia('(pointer: coarse)').matches) $('keys').textContent = 'Swipe to sneak. Tap yourself to wait.'
$('rewind').onclick = rewind
$('wait').onclick = () => step(WAIT)
$('hint').onclick = hint
$('retry').onclick = rewind
$('restart').onclick = restart
$('again').onclick = restart
$('watch').onclick = watchPerfect
$('stop').onclick = restart
$('share').onclick = share

let before = 0

function frame(now) {
  const passed = Math.min(100, now - before)
  before = now
  Scene.seconds += passed / 1000
  const alarmed = read(here().thief).loot && game.mode !== 'away' ? 1 : 0
  Scene.alarm += (alarmed - Scene.alarm) * Math.min(1, passed / 300)
  if (Scene.leaving) Scene.leaving = Math.min(1, Scene.leaving + passed / 700)

  if (Scene.glide < 1) {
    Scene.glide = Math.min(1, Scene.glide + passed / GLIDE)
    if (Scene.glide === 1) arrive()
  }
  if (Scene.glide === 1) {
    if (game.auto?.length) step(game.auto.shift())
    else if (game.queued !== null) {
      const { queued } = game
      game.queued = null
      step(queued)
    } else keepRunning()
  }
  Scene.draw()
  requestAnimationFrame(frame)
}

Rules.load().then(() => {
  load()
  Scene.canvas = $('board')
  Scene.ctx = $('board').getContext('2d')
  drawMute()
  if (!openLink()) {
    const next = PLACES.findIndex((_, level) => !game.best[level])
    openLevel(Math.max(0, next))
  }
  requestAnimationFrame(frame)
})
