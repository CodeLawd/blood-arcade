// Measures how good Hard is, in the real Wasm module.
//
//   node test/measure.mjs          how far it looks in a few openings, 2.5 seconds each
//   node test/measure.mjs 10 45    random positions with 10 discs, for about 45 seconds:
//                                  is the move Hard picks in 2.5 seconds as good as the best one?
import { readFile } from 'node:fs/promises'

const THINK_MS = 2500
const PROOF_MS = 25000
const HARD = 2
const SLOTS = 1 << 22

const bytes = await readFile(new URL('../dist/smirk.wasm', import.meta.url))
const { instance: { exports: blood } } = await WebAssembly.instantiate(bytes)
blood.__wasm_call_ctors?.()
const table = blood.blood_alloc(SLOTS * 8, 16) >>> 0
const thought = blood.blood_alloc(24, 16) >>> 0

function clear(at, length) {
  new Uint8Array(blood.memory.buffer, at, length).fill(0)
}

/** Lets Hard think. With `prove`, it goes on past its own limit until it is certain. */
function think(code, ms, prove = false) {
  clear(thought, 24)
  const view = new DataView(blood.memory.buffer, thought, 24)
  const start = performance.now()
  let settled = false
  while (!settled && performance.now() - start < ms) {
    const done = blood.smirk_think(code, HARD, 0n, 400000, table, SLOTS, thought)
    settled = done === 1
    if (done === 2) {
      if (!prove) break
      view.setUint32(20, 0, true)
      // Start the count again, or every slice would end at the limit.
      view.setBigUint64(0, 0n, true)
    }
  }
  return {
    seconds: Number(((performance.now() - start) / 1000).toFixed(2)),
    positions: Number(view.getBigUint64(0, true)),
    depth: view.getUint32(8, true),
    column: view.getUint32(12, true),
    score: view.getInt32(16, true),
    settled,
  }
}

const play = moves => [...moves].reduce((code, col) => blood.smirk_drop(code, Number(col)), blood.smirk_start())
const result = score => (blood.smirk_last_disc(score) ? Math.sign(score) : 0)

function randomPosition(discs) {
  for (;;) {
    let code = blood.smirk_start()
    let placed = 0
    while (placed < discs) {
      const next = blood.smirk_drop(code, Math.floor(Math.random() * 7))
      if (!next || blood.smirk_outcome(next)) break
      code = next
      placed += 1
    }
    // Leave out positions that are over in one move.
    if (placed === discs && !blood.smirk_wins(code, 0) && !blood.smirk_wins(code, 1)) return code
  }
}

const discs = Number(process.argv[2] ?? 0)
if (!discs) {
  const openings = ['', '3', '33', '3333', '3332', '3333321122', '02461350']
  console.table(openings.map(moves => {
    clear(table, SLOTS * 8)
    return { moves: moves || '(empty)', ...think(play(moves), THINK_MS) }
  }))
} else {
  const until = performance.now() + Number(process.argv[3] ?? 45) * 1000
  const tally = { discs, tried: 0, settledInTime: 0, best: 0, worse: 0, unknown: 0 }
  while (performance.now() < until) {
    const code = randomPosition(discs)
    clear(table, SLOTS * 8)
    const quick = think(code, THINK_MS)
    tally.tried += 1
    if (quick.settled) {
      tally.settledInTime += 1
      tally.best += 1
      continue
    }
    const truth = think(code, PROOF_MS, true)
    const after = think(blood.smirk_drop(code, quick.column), PROOF_MS, true)
    if (!truth.settled || !after.settled) tally.unknown += 1
    else if (-result(after.score) === result(truth.score)) tally.best += 1
    else tally.worse += 1
  }
  console.log(JSON.stringify(tally))
}
