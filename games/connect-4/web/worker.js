// Runs the Blood search away from the page, so the page never freezes.
//
// In:  { wasm }                                    once, the module's bytes
//      { id, code, level, seed, ms }               think about a position for up to `ms`
//      { id: null }                                stop thinking
// Out: { id, nodes, depth, col, score, done, last } progress; `last` ends the thought

const SLICE = 300000
const THOUGHT_BYTES = 24

let blood
let table
let slots = 1 << 22
let thought
let current = null

async function load(wasm) {
  const { instance } = await WebAssembly.instantiate(wasm)
  blood = instance.exports
  blood.__wasm_call_ctors?.()
  thought = blood.blood_alloc(THOUGHT_BYTES, 16) >>> 0
  table = blood.blood_alloc(slots * 8, 16) >>> 0
  // 32 MB is fine on most devices. Small ones get a smaller table and a weaker memory.
  while (!table && slots > 1024) {
    slots /= 2
    table = blood.blood_alloc(slots * 8, 16) >>> 0
  }
  if (!thought || !table) throw new Error('Not enough memory for the search')
  new Uint8Array(blood.memory.buffer, table, slots * 8).fill(0)
}

/** Reads the `Thought` struct from `robot.blood`. */
function readThought() {
  const view = new DataView(blood.memory.buffer, thought, THOUGHT_BYTES)
  return {
    nodes: Number(view.getBigUint64(0, true)),
    depth: view.getUint32(8, true),
    col: view.getUint32(12, true),
    score: view.getInt32(16, true),
    done: view.getUint32(20, true),
  }
}

async function think({ id, code, level, seed, ms }) {
  new Uint8Array(blood.memory.buffer, thought, THOUGHT_BYTES).fill(0)
  const end = performance.now() + ms
  for (;;) {
    blood.smirk_think(code, level, seed, SLICE, table, slots, thought)
    const now = readThought()
    const last = now.done > 0 || performance.now() >= end
    postMessage({ id, ...now, last })
    if (last) return
    // Let a newer message in. If one came, this search is no longer wanted.
    await new Promise(resolve => setTimeout(resolve))
    if (current !== id) return
  }
}

let ready
onmessage = async ({ data }) => {
  if (data.wasm) {
    ready = load(data.wasm)
    return
  }
  current = data.id
  await ready
  if (data.id !== null && current === data.id) think(data)
}

// A failed promise does not reach the page by itself; an error thrown from a timer does.
onunhandledrejection = event => setTimeout(() => { throw event.reason })
