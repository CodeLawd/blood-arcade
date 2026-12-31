// The bridge to the Blood module. Every rule lives on the other side: this file sends tapes (what
// each self pressed, 3 bits per second) and gets back frames to draw.

const LOOP = 10
const KEY = { wait: 0, up: 1, right: 2, down: 3, left: 4 }

const HINT_STUCK = 0
const HINT_UNKNOWN = 99

const FRAME_HEAD = 5
const OUT_WORDS = 1024
const TAPE_WORDS = 8

async function startEngine() {
  const bytes = Uint8Array.from(atob(WASM_BASE64), (c) => c.charCodeAt(0))
  const { instance } = await WebAssembly.instantiate(bytes, {})
  const blood = instance.exports
  blood.__wasm_call_ctors?.()
  const out = blood.blood_alloc(OUT_WORDS * 4, 16) >>> 0
  const tapesAt = blood.blood_alloc(TAPE_WORDS * 4, 16) >>> 0

  // Memory can move when the module grows, so views are made fresh for every call.
  const read = (count) => [...new Uint32Array(blood.memory.buffer, out, count)]
  const send = (tapes) => new Uint32Array(blood.memory.buffer, tapesAt, TAPE_WORDS).set(tapes)

  return {
    roomCount: blood.mm_rooms(),

    room(number) {
      const [width, crew, fewest, start, ...codes] = read(blood.mm_room(number, out, OUT_WORDS))
      const tiles = codes.map((code) => String.fromCharCode(code))
      return { number, width, height: tiles.length / width, crew, fewest, start, tiles }
    },

    // Frames 0 to `ticks`. The last tape belongs to the current self.
    play(number, tapes, ticks) {
      send(tapes)
      const words = read(blood.mm_play(number, tapesAt, tapes.length, ticks, out, OUT_WORDS))
      const size = FRAME_HEAD + tapes.length * 2
      const frames = []
      for (let at = 0; at < words.length; at += size) {
        frames.push(readFrame(words.slice(at, at + size)))
      }
      return frames
    },

    // `needed` is how many more selves the quickest plan takes, or one of the HINT values.
    hint(number, tapes) {
      send(tapes)
      const needed = blood.mm_hint(number, tapesAt, tapes.length, out, OUT_WORDS)
      return { needed, tape: read(1)[0] }
    },
  }
}

function readFrame([doors, loot, holder, won, beam, ...selves]) {
  const frame = { doors, loot, holder: holder - 1, won: won === 1, beam, selves: [] }
  for (let i = 0; i < selves.length; i += 2) {
    const state = selves[i + 1]
    frame.selves.push({ cell: selves[i], zapped: state === 1, bumped: state === 2 })
  }
  return frame
}

const toTape = (keys) => keys.reduce((tape, key, tick) => tape | (key << (tick * 3)), 0) >>> 0

const keyAt = (tape, tick) => (tape >>> (tick * 3)) & 7

// Whether a number from a link is a tape: ten keys, each one a direction or a wait.
function isTape(tape) {
  if (!Number.isInteger(tape) || tape < 0 || tape >= 2 ** (LOOP * 3)) return false
  return Array.from({ length: LOOP }, (_, tick) => keyAt(tape, tick)).every((key) => key <= KEY.left)
}

// Seconds until the last real key press. After that the self only waits.
function tapeLength(tape) {
  let length = LOOP
  while (length > 0 && keyAt(tape, length - 1) === KEY.wait) length--
  return length
}
