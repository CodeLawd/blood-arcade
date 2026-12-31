// Plays the built page in headless Chrome with real mouse and touch input: one win, one loss and
// one draw, plus undo, hint, keyboard, sharing and replay. Run after ./build.sh:
//
//   node test/play.mjs            all of it, in three browsers at once
//   node test/play.mjs phone      one part: desktop, phone or draw
//
// The player's moves come from the same Wasm module, loaded here a second time.
import assert from 'node:assert/strict'
import { readFile } from 'node:fs/promises'
import { openPage } from './browser.mjs'

const SLOTS = 1 << 18
const HARD = 2
const module = await WebAssembly.compile(await readFile(new URL('../dist/smirk.wasm', import.meta.url)))
const { exports: blood } = await WebAssembly.instantiate(module)
blood.__wasm_call_ctors?.()
const table = blood.blood_alloc(SLOTS * 8, 16) >>> 0
const thought = blood.blood_alloc(24, 16) >>> 0
new Uint8Array(blood.memory.buffer, table, SLOTS * 8).fill(0)

const pause = ms => new Promise(resolve => setTimeout(resolve, ms))

/** What each column is worth to the player to move. */
function scores(played) {
  const code = played.reduce((position, col) => blood.smirk_drop(position, col), blood.smirk_start())
  const list = []
  for (let col = 0; col < 7; col += 1) {
    const next = blood.smirk_drop(code, col)
    if (!next) continue
    const outcome = blood.smirk_outcome(next)
    if (outcome) {
      list.push({ col, score: outcome === 3 ? 0 : 60 })
      continue
    }
    new Uint8Array(blood.memory.buffer, thought, 24).fill(0)
    blood.smirk_think(next, HARD, 0n, 200000, table, SLOTS, thought)
    list.push({ col, score: -new DataView(blood.memory.buffer).getInt32(thought + 16, true) })
  }
  return list
}

const AIMS = {
  win: score => score,
  lose: score => -score,
}

const FIXED_RANDOM = 0.5
const FIXED_SEED = BigInt(FIXED_RANDOM * 2 ** 48)

/**
 * Finds your columns for a drawn game against Easy. With a fixed random number Easy always answers
 * a position the same way, so random games can be tried here first, thousands a second.
 */
function planDraw() {
  let state = 1
  for (let game = 0; game < 500000; game += 1) {
    let code = blood.smirk_start()
    const yours = []
    while (blood.smirk_outcome(code) === 0) {
      let next = 0n
      while (!next) {
        state = (state * 48271) % 2147483647
        next = blood.smirk_drop(code, state % 7)
      }
      yours.push(state % 7)
      code = next
      if (blood.smirk_outcome(code)) break
      new Uint8Array(blood.memory.buffer, thought, 24).fill(0)
      blood.smirk_think(code, 0, FIXED_SEED, 1, table, SLOTS, thought)
      code = blood.smirk_drop(code, new DataView(blood.memory.buffer).getUint32(thought + 12, true))
    }
    if (blood.smirk_outcome(code) === 3) return yours
  }
  throw new Error('No drawn game found')
}

const idle = '["you", "over"].includes(game.turn)'
const playedIn = page => page.evaluate('game.played')
const outcomeIn = page => page.evaluate('rules.outcome(now())')

async function choose(page, { level, starter = 'you' }) {
  await page.press(`#levels [data-value="${level}"]`)
  await page.press(`#starters [data-value="${starter}"]`)
  await page.until(idle)
}

async function playTo(page, aim, name) {
  for (;;) {
    await page.until(idle)
    if (await page.evaluate('game.turn') === 'over') return outcomeIn(page)
    const played = await playedIn(page)
    const options = scores(played)
    const value = option => AIMS[aim](option.score)
    const best = options.reduce((a, b) => (value(b) > value(a) ? b : a))
    await page.column(best.col)
    if (played.length === 12) await page.shot(`${name}-middle`)
  }
}

async function ending(page, aim, expected, name) {
  assert.equal(await playTo(page, aim, name), expected)
  await pause(900)
  await page.shot(name)
  const said = await page.evaluate('robot.lastSaid')
  console.log(`ok ${name}: "${said}" after ${(await playedIn(page)).length} discs`)
}

async function onPage(size, run) {
  const page = await openPage(size)
  try {
    await run(page)
    assert.deepEqual(page.problems, [])
  } finally {
    await page.close()
  }
}

/** Every line Smirk can say has to fit in its bubble. */
async function everyLineFits(page) {
  const tooLong = await page.evaluate(`(() => {
    const room = robot.bubble.clientHeight
    const lines = Object.values(LINES).flatMap(entry => (typeof entry === 'function' ? entry(21) : entry))
    const before = robot.line.textContent
    robot.bubble.classList.add('loud')
    const long = lines.filter(text => {
      robot.line.textContent = text
      return robot.line.offsetHeight > room
    })
    robot.bubble.classList.remove('loud')
    robot.line.textContent = before
    return long
  })()`)
  assert.deepEqual(tooLong, [])
}

async function desktop() {
  await onPage({ width: 1280, height: 720 }, async page => {
    await choose(page, { level: 0 })
    await ending(page, 'win', 'first', 'desktop-win')

    const text = await page.evaluate('shareText()')
    assert.match(text, /^I beat the robot at Connect 4 in \d+ moves on easy!/)
    assert.doesNotMatch(text, /file:|Users/)

    const played = await playedIn(page)
    await page.press('#replay')
    await page.until('game.turn === "over"', 40000)
    assert.deepEqual(await playedIn(page), played)

    // Undo after the end goes back to the last decision.
    await page.press('#undo')
    assert.equal(await page.evaluate('game.turn'), 'you')
    assert.equal((await playedIn(page)).length, played.length - 1)

    // The link opens the same game, and a made-up one is ignored.
    const link = await page.evaluate(`game.played = ${JSON.stringify(played)}, '#' + linkCode()`)
    await page.open('?shared' + link)
    await page.until('game.turn === "over"', 40000)
    assert.deepEqual(await playedIn(page), played)
    await page.shot('desktop-shared')
    await page.open('?broken#y1-7777777')
    await page.until('game.turn === "you"')
    console.log('ok share text, replay, undo after the end, links')
  })
}

async function phone() {
  await onPage({ width: 390, height: 844, touch: true }, async page => {
    await choose(page, { level: 2, starter: 'robot' })
    await ending(page, 'lose', 'first', 'phone-loss')
  })
  await onPage({ width: 360, height: 640, touch: true }, async page => {
    const size = await page.evaluate('[document.documentElement.scrollWidth, document.documentElement.scrollHeight]')
    assert.deepEqual(size, [360, 640])

    await everyLineFits(page)

    // Undo while the robot thinks, then a hint, which must not make the move itself.
    await choose(page, { level: 2 })
    await page.column(3)
    await page.until('game.turn === "robot"')
    await pause(300)
    await page.shot('small-thinking')
    await page.press('#undo')
    await pause(400)
    assert.deepEqual(await playedIn(page), [])
    await page.press('#hint')
    await page.until('document.querySelector(".glow.on")')
    await page.shot('small-hint')
    assert.deepEqual(await playedIn(page), [])

    // A drag lets go over another column.
    const box = await page.evaluate('(({ x, y, width }) => ({ x, y, width }))(board.layer.getBoundingClientRect())')
    const at = col => ({ x: box.x + box.width * (col + 0.5) / 7, y: box.y + 50 })
    await page.send('Input.dispatchTouchEvent', { type: 'touchStart', touchPoints: [at(0)] })
    await page.send('Input.dispatchTouchEvent', { type: 'touchMove', touchPoints: [at(5)] })
    await page.send('Input.dispatchTouchEvent', { type: 'touchEnd', touchPoints: [] })
    await page.until(idle)
    assert.equal((await playedIn(page))[0], 5)

    console.log('ok small phone: fits, undo while thinking, hint, drag')
  })
}

async function draw() {
  await onPage({ width: 1024, height: 768 }, async page => {
    await page.evaluate(`Math.random = () => ${FIXED_RANDOM}`)
    await choose(page, { level: 0 })
    for (const col of planDraw()) {
      await page.until(idle)
      await page.column(col)
    }
    await page.until('game.turn === "over"')
    assert.equal(await outcomeIn(page), 'draw')
    assert.equal((await playedIn(page)).length, 42)
    await page.shot('desktop-draw')
    console.log(`ok desktop-draw: "${await page.evaluate('robot.lastSaid')}"`)

    // Keyboard only: a number key, then Enter on a focused column.
    await page.press('#again')
    await page.until('game.turn === "you"')
    const key = async (name, text) => {
      await page.send('Input.dispatchKeyEvent', { type: 'keyDown', key: name, text, windowsVirtualKeyCode: name === 'Enter' ? 13 : 0 })
      await page.send('Input.dispatchKeyEvent', { type: 'keyUp', key: name })
    }
    await key('2', '2')
    await page.until('game.turn === "you" && game.played.length === 2')
    await page.evaluate('document.querySelector("#columns button:nth-child(7)").focus()')
    await key('Enter', '\r')
    await page.until('game.turn === "you" && game.played.length === 4')
    const played = await playedIn(page)
    assert.deepEqual([played[0], played[2]], [1, 6])
    console.log('ok keyboard')
  })
  await onPage({ width: 844, height: 390, touch: true }, async page => {
    await everyLineFits(page)
    const size = await page.evaluate('[document.documentElement.scrollWidth, document.documentElement.scrollHeight]')
    assert.deepEqual(size, [844, 390])
    console.log('ok phone on its side: fits')
  })
}

const parts = { desktop, phone, draw }
const chosen = process.argv.length > 2 ? process.argv.slice(2) : Object.keys(parts)
const results = await Promise.allSettled(chosen.map(name => parts[name]()))
const failed = results.filter(result => result.status === 'rejected')
failed.forEach(result => console.error(result.reason))
process.exit(failed.length ? 1 : 0)
