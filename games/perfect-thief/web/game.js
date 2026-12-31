// Runs the game: input, heists, and what the page says about them.

const PLACES = [
  {
    name: 'The Corner Museum', gem: '#7df3ff', loot: 'Blue Moon diamond',
    goal: 'Steal the diamond, then get back out. Stay off the red tiles!',
    wall: '#2f8f89', trim: '#4fbdb3', sky: '#3b5f86', front: '#1d6a70', floor: ['#3b3270', '#332b63'],
  },
  {
    name: 'The Palm House', gem: '#ff9ec0', loot: 'Pink Orchid diamond',
    goal: 'Hide in a plant. No torch can see you there.',
    wall: '#66953f', trim: '#8fbf62', sky: '#3f6b4c', front: '#3f6b3c', floor: ['#2d5250', '#274846'],
  },
  {
    name: 'The Old Castle', gem: '#ff6b6b', loot: 'Dragon Heart diamond',
    goal: 'The diamond is locked away. Find the key first.',
    wall: '#767a9c', trim: '#a3a7c8', sky: '#5b5075', front: '#555a7c', floor: ['#543a45', '#4a323d'],
  },
  {
    name: 'The Midnight Bank', gem: '#ffd23f', loot: 'Gold Rush diamond',
    goal: 'Press the button to cut the power. It comes back after 9 steps!',
    wall: '#3b68b3', trim: '#6191de', sky: '#33508f', front: '#2b4a86', floor: ['#2c2f55', '#25284a'],
  },
  {
    name: 'The Lost Pyramid', gem: '#b38cff', loot: 'Pharaoh diamond',
    goal: 'Grab the frying pan. It is good for one bonk.',
    wall: '#cc943c', trim: '#f0be66', sky: '#8a5a36', front: '#a06a2c', floor: ['#5d4034', '#52382e'],
  },
  {
    name: 'The Sky Vault', gem: '#7dffb8', loot: 'Northern Light diamond',
    goal: 'Taking the diamond wakes the guards. Leave by the other door!',
    wall: '#a94588', trim: '#d86bb2', sky: '#6b3a86', front: '#74306f', floor: ['#2e2a63', '#272356'],
  },
]

const GLIDE = 165 // milliseconds per step
const HOLD = 230 // how long to hold a direction before running
const LETTERS = 'urdlw' // one per choice, for links
const KEYS = {
  ArrowUp: 0, ArrowRight: 1, ArrowDown: 2, ArrowLeft: 3, w: 0, d: 1, s: 2, a: 3, ' ': WAIT,
}

const $ = id => document.getElementById(id)

// Titles for the stars you hold, best first.
const RANKS = [[18, 'Perfect Thief'], [14, 'Mastermind'], [10, 'Cat Burglar'], [6, 'Night Crawler'], [3, 'Sneak'], [0, 'Rookie']]
const PHEWS = ['Phew!', 'Too close!', 'Missed me!', 'So close!']

const game = {
  level: 0,
  mode: 'play', // play, caught, away, show
  moments: [], // everything since the start: { thief, look, cold, seen }
  steps: [], // the choices that led here
  queued: null, // a choice made while the last step was still playing
  held: null, // { choice, since } while a direction is held
  outcome: FINE,
  caughtAt: 0,
  perfect: [], // a shortest heist, from the search
  finished: null, // the last finished heist: { steps, count, seen }
  auto: null, // choices still to play while watching a perfect heist
  rival: null, // tiles of a friend's run
  best: {}, // the best run, by level: { count, seen }
  pars: [], // steps in a shortest heist, by level
  lastPhew: 0, // the step of the last near miss, so they stay special
}

// --- Saved progress ---

function load() {
  try {
    const saved = JSON.parse(localStorage.perfectThief3 || '{}')
    game.best = saved.best || {}
    Sound.muted = saved.muted || false
  } catch {
    // Private windows may refuse storage. Progress then lasts until the tab closes.
  }
}

// Three stars for a perfect heist, two for a good one, one for getting away at all. A thief who was
// seen is never perfect.
function starsFor(level, run) {
  if (!run) return 0
  const par = game.pars[level]
  return run.count <= par && !run.seen ? 3 : run.count <= par * 1.25 ? 2 : 1
}

function better(level, a, b) {
  const more = starsFor(level, a) - starsFor(level, b)
  return more > 0 || (more === 0 && a.count < b.count)
}

const allStars = () => PLACES.reduce((sum, _, level) => sum + starsFor(level, game.best[level]), 0)
const rankOf = stars => RANKS.find(([least]) => stars >= least)[1]

function save() {
  try {
    localStorage.perfectThief3 = JSON.stringify({ best: game.best, muted: Sound.muted })
    // The lobby shows this line on the game's cabinet.
    if (allStars()) localStorage['arcade-perfect-thief'] = `${allStars()} of 18 stars · ${rankOf(allStars())}`
  } catch {
    // See load().
  }
}

// --- Heists ---

function openLevel(level, rival = null) {
  game.level = level
  game.rival = rival
  game.finished = null
  Scene.clearWords()
  Scene.open(Rules.place(level), PLACES[level])
  document.body.style.setProperty('--sky', PLACES[level].sky)
  game.perfect = Rules.advise(level, Rules.start(level))
  Sound.rise()
  $('where').textContent = `Heist ${level + 1}: ${PLACES[level].name}`
  $('card').firstChild.textContent = `Heist ${level + 1}`
  $('card').lastChild.textContent = PLACES[level].name
  $('card').animate(
    [{ opacity: 1 }, { opacity: 1, offset: .7 }, { opacity: 0 }], { duration: 1500 })
  restart()
}

function restart() {
  game.mode = 'play'
  game.moments = [moment(Rules.start(game.level), {}, false)]
  game.steps = []
  game.auto = null
  game.queued = null
  game.held = null
  game.lastPhew = 0
  Scene.clearWords()
  Scene.leaving = 0
  Scene.alarm = 0
  Scene.heading = 0
  show(game.moments[0], game.moments[0])
  Scene.glide = 1
  Scene.settleThief()
  settle()
  drawLevels()
}

// A thief and everything the page needs to draw around it. `cold` remembers where guards fell, and
// `seen` whether anyone has seen the thief so far.
function moment(thief, cold, seen) {
  return { thief, cold, seen, look: Rules.look(game.level, thief) }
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
  const after = moment(thief, cold, before.seen || outcome === SEEN)
  game.moments.push(after)
  game.steps.push(choice)
  game.outcome = outcome
  game.by = by
  // The light falls where you stood a moment ago.
  game.phew = outcome === FINE && !was.alarm && now.tile !== was.tile && Scene.danger.tiles.has(was.tile)
    && game.mode === 'play' && game.steps.length - game.lastPhew > 6
  show(before, after)
  moveRival()
  Sound.step(game.steps.length, now.loot || now.alarm)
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
    Scene.shout(now.tile, 'BONK!', 'gold')
    Scene.burst(now.tile)
    Scene.stage.shake(.16)
  }
  if (game.outcome === CAUGHT) return caught()
  if (now.loot && !was.loot) {
    Sound.loot()
    Scene.burst(now.tile, PLACES[game.level].gem)
    Scene.shout(now.tile, 'GOT IT!', 'good')
  }
  if ((now.key && !was.key) || (now.pan && !was.pan)) {
    Sound.item()
    Scene.burst(now.tile)
  }
  if (mark === 'B' && was.tile !== now.tile) {
    Sound.power(false)
    Scene.shout(now.tile, 'Lights out!', 'cool')
  }
  if (was.outage === 1 && !now.outage) Sound.power(true)
  if (mark === 'P' && was.tile !== now.tile) Sound.rustle()
  if (game.outcome === AWAY) return away()
  if (game.outcome === SEEN) raiseAlarm()
  if (was.alarm && !now.alarm) {
    Sound.phew()
    Scene.shout(now.tile, 'Lost them!', 'good')
  }
  if (game.phew) {
    game.lastPhew = game.steps.length
    Sound.phew()
    Scene.shout(now.tile, PHEWS[game.steps.length % PHEWS.length], 'cool', .8)
  }
  settle()
}

// Somebody saw the thief: now it has to run.
function raiseAlarm() {
  const kind = Scene.place.kinds[game.by]
  game.held = null
  game.queued = null
  Scene.spotter = game.by
  Scene.shout(kind ? here().look[game.by].tile : here().thief[0], kind === CAMERA ? 'Smile!' : kind ? 'HEY!' : 'ZAP!')
  Scene.stage.shake(.12)
  Sound.alarm()
}

function goalText(now) {
  if (game.mode === 'show') return 'This is a perfect heist. Nobody can do it in fewer steps.'
  if (now.alarm === ALARM) return now.loot ? 'Run for the way out, or shake them off!' : 'They saw you. Run! Get out of sight!'
  if (now.alarm) return `They lost sight of you. Stay hidden for ${now.alarm} more!`
  if (now.crew.some(Boolean)) return 'You lost them. They are walking back, so keep out of the light.'
  return now.loot ? 'You have it! Now get out!' : PLACES[game.level].goal
}

// Brings the page up to date with where the thief now stands.
function settle() {
  const { thief } = here()
  const now = read(thief)
  showPanel(game.mode)
  $('steps').textContent = game.steps.length
  $('rewind').disabled = !game.steps.length
  document.body.classList.toggle('chased', now.alarm > 0)
  $('goal').textContent = goalText(now)
  $('bag').replaceChildren(...['key', 'pan'].filter(item => now[item]).map(item => BAG[item]))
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
    // In a chase they have seen you already, so only a grab counts.
    const lights = read(thief).alarm ? [] : Rules.look(game.level, thief, true)
    for (const post of lights) {
      if (!post.awake) continue
      for (let i = 0; i <= post.reach; i++) tiles.add(post.tile + stride[post.facing] * i)
    }
    for (let choice = 0; choice <= WAIT; choice++) {
      const next = Rules.step(game.level, thief, choice)
      if (next.outcome === CAUGHT || next.outcome === SEEN) steps.add(next.thief[0])
    }
  }
  Scene.danger = { tiles, steps }
}

function caught() {
  game.mode = 'caught'
  game.held = null
  game.queued = null
  game.caughtAt = performance.now()
  Object.assign(Scene, { mood: 'sad', spotter: game.by, danger: { tiles: new Set(), steps: new Set() } })
  Scene.shout(here().thief[0], 'GOTCHA!')
  Scene.stage.shake(.2)
  Sound.caught()
  $('goal').textContent = 'So close. Try another way round!'
  showPanel('caught')
}

function away() {
  const { level, steps, perfect } = game
  const rankBefore = rankOf(allStars())
  if (game.mode === 'show') {
    game.auto = null
  } else {
    game.finished = { steps: [...steps], count: steps.length, seen: here().seen }
    if (!game.best[level] || better(level, game.finished, game.best[level])) {
      const { count, seen } = game.finished
      game.best[level] = { count, seen }
    }
    save()
  }
  const run = game.finished ?? { count: steps.length, seen: false }
  const { count, seen } = run
  const stars = starsFor(level, run)
  const spare = count - perfect.length
  game.mode = 'away'
  Scene.danger = { tiles: new Set(), steps: new Set() }
  Scene.rival = null
  Scene.mood = 'smug'
  Scene.leaving = .01
  Scene.confetti()
  Sound.win()
  showStars(stars)
  drawLevels()
  $('goal').textContent = `The ${PLACES[level].loot} is yours!`
  $('away-title').textContent = seen ? 'What an escape!' : spare ? 'You got away!' : 'The perfect heist!'
  const rank = rankOf(allStars())
  $('rank').textContent = rank === rankBefore ? `${rank} · ${allStars()} of 18 stars` : `New rank: ${rank}!`
  $('rank').classList.toggle('new', rank !== rankBefore)
  const race = game.rival && game.finished ? raceResult(count) : ''
  $('away-text').textContent = race + (seen
    ? `${count} steps, with guards on your tail. A perfect thief is never seen.`
    : spare
    ? `${count} steps. ${spare < 4 ? `Only ${spare} too many!` : `A perfect thief needs ${perfect.length}.`}`
    : `${count} steps. Nobody can do it in fewer.`)
  const last = level === PLACES.length - 1
  $('next').textContent = last ? 'Share my heist' : 'Next heist'
  $('next').onclick = last ? share : () => { Sound.pick(); openLevel(level + 1) }
  $('share').hidden = last
  $('watch').hidden = !spare && !seen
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
  Scene.clearWords()
  show(undone, here())
  Scene.glide = 1
  Sound.rewind()
  settle()
}

// Back to the last moment when nobody was after the thief.
function rewindChase() {
  while (game.steps.length > 1 && read(game.moments.at(-2).thief).alarm) {
    game.moments.pop()
    game.steps.pop()
  }
  rewind()
}

function hint() {
  if (game.mode !== 'play' || Scene.glide < 1) return
  const way = Rules.advise(game.level, here().thief)
  const chased = read(here().thief).alarm > 0
  Sound.pick()
  if (!way) {
    $('goal').textContent = chased
      ? 'They have you cornered. Rewind a little!'
      : 'Nobody gets out of here unseen. Rewind a little, or run for it!'
    return
  }
  let { thief } = here()
  Scene.trail = way.slice(0, 5).map(choice => {
    thief = Rules.step(game.level, thief, choice).thief
    return thief[0]
  })
  $('goal').textContent = way[0] === WAIT ? 'Wait a moment, then follow the dots.'
    : chased ? 'Follow the dots to lose them.' : 'Follow the dots.'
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
  document.body.className = name
}

function drawLevels() {
  $('levels').replaceChildren(...PLACES.map((place, level) => {
    const button = document.createElement('button')
    const stars = starsFor(level, game.best[level])
    button.textContent = level + 1
    button.dataset.stars = '★'.repeat(stars)
    button.setAttribute('aria-label', `Heist ${level + 1}, ${place.name}${stars ? `, ${stars} of 3 stars` : ''}`)
    button.className = game.best[level] ? 'won' : ''
    if (level === game.level) button.setAttribute('aria-current', 'true')
    button.onclick = () => { Sound.pick(); openLevel(level) }
    return button
  }))
}

const BAG = { key: '🔑', pan: '🍳' }

// Stars land one after the other, each with its own note.
function showStars(count) {
  $('stars').setAttribute('aria-label', `${count} of 3 stars`)
  $('stars').replaceChildren(...[0, 1, 2].map(i => {
    const star = document.createElement('i')
    star.textContent = '★'
    star.className = i < count ? 'on' : ''
    star.style.animationDelay = `${.35 + i * .22}s`
    if (i < count) Sound.star(i)
    return star
  }))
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
    if (next.outcome !== FINE && next.outcome !== SEEN) return null
    thief = next.thief
    tiles.push(thief[0])
  }
  return null
}

async function share(event) {
  const button = event.currentTarget
  const label = button.textContent
  const run = game.finished?.steps || game.perfect
  const seen = game.finished?.seen
  const spare = run.length - game.perfect.length
  const dare = seen ? 'Can you do it without being seen?'
    : spare ? `Can you do it in ${run.length - 1}?` : 'Nobody can do it in fewer. Can you match me?'
  const how = seen ? 'with guards on my tail' : `in ${run.length} steps`
  const text = `I stole the ${PLACES[game.level].loot} ${how}. ${dare}`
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
  const friend = Art.raccoon()
  friend.loot.add(Art.diamond(PLACES[link.level].gem))
  friend.loot.visible = true
  friend.move({ time: .4, mood: 'smug' })
  Scene.stage.portrait(friend.root, $('challenge-thief'), { height: 1.35 })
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
$('unsee').onclick = rewindChase
$('restart').onclick = restart
$('again').onclick = restart
$('watch').onclick = watchPerfect
$('stop').onclick = restart
$('share').onclick = share

let before = 0

function frame(now) {
  const passed = Math.min(100, now - before)
  let extra = 0
  before = now
  Scene.seconds += passed / 1000
  const { loot, alarm } = read(here().thief)
  const alarmed = (loot || alarm) && game.mode !== 'away' ? 1 : 0
  Scene.alarm += (alarmed - Scene.alarm) * Math.min(1, passed / 300)
  if (Scene.leaving) Scene.leaving = Math.min(1, Scene.leaving + passed / 700)

  if (Scene.glide < 1) {
    Scene.glide += passed / GLIDE
    if (Scene.glide >= 1) {
      extra = Scene.glide - 1
      Scene.glide = 1
      arrive()
    }
  }
  if (Scene.glide === 1) {
    if (game.auto?.length) step(game.auto.shift())
    else if (game.queued !== null) {
      const { queued } = game
      game.queued = null
      step(queued)
    } else keepRunning()
    // Time left over goes into the next step, so a run has no hitches.
    if (Scene.glide === 0) Scene.glide = Math.min(.9, extra)
  }
  Scene.draw(passed / 1000)
  requestAnimationFrame(frame)
}

Rules.load().then(() => {
  load()
  game.pars = PLACES.map((_, level) => Rules.advise(level, Rules.start(level)).length)
  Scene.start($('board'))
  drawMute()
  if (!openLink()) {
    const next = PLACES.findIndex((_, level) => !game.best[level])
    openLevel(Math.max(0, next))
  }
  requestAnimationFrame(frame)
})
