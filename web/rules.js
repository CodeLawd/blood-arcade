// Talks to the Blood module. Every rule, search and win check happens in there; see main.blood.
//
// A piece here is { kind, tile, facing }. Tiles count row by row from the top left. Facing is
// 0 up, 1 right, 2 down, 3 left. The night runs in beats, and staff repeat themselves every six.

const GUARD = 1
const CAMERA = 2
const DOOR = 3
const BEATS = 6
const LEVELS = 5

const Rules = {
  async load() {
    const bytes = Uint8Array.from(atob('__WASM__'), char => char.charCodeAt(0))
    const { instance } = await WebAssembly.instantiate(bytes)
    this.wasm = instance.exports
    this.wasm.__wasm_call_ctors?.()
  },

  // Calls an export, passing pieces in and reading words out through Wasm memory.
  call(name, level, pieces, room = 0) {
    const { wasm } = this
    const input = wasm.blood_alloc(256, 16) >>> 0
    const output = room && wasm.blood_alloc(room * 4, 16) >>> 0
    const args = [level]
    if (pieces) {
      new Uint32Array(wasm.memory.buffer, input, 64).set(pieces.map(pack))
      args.push(input, pieces.length)
    }
    if (room) args.push(output, room)
    const answer = wasm[name](...args) >>> 0
    // Memory may have grown during the call, so look at it afresh.
    const words = room ? [...new Uint32Array(wasm.memory.buffer, output, answer)] : answer
    wasm.blood_free(input, 256)
    if (room) wasm.blood_free(output, room * 4)
    return words
  },

  museum(level) {
    const words = this.call('pt_museum', level, null, 16)
    const [width, height, guards, cameras, doors, fewest, diamond] = words
    return {
      width, height, fewest, diamond,
      budget: { [GUARD]: guards, [CAMERA]: cameras, [DOOR]: doors },
      open: tilesIn(words[7], words[8]),
      entrances: tilesIn(words[9], words[10]),
      frames: tilesIn(words[11], words[12]),
    }
  },

  fits(level, pieces) {
    return pieces.length <= 64 && this.call('pt_fits', level, pieces) === 1
  },

  answer(level) {
    return this.call('pt_answer', level, null, 16).map(unpack)
  },

  // For each piece, for each beat: where it is, which way it faces and the tiles it lights.
  watch(level, pieces) {
    const words = this.call('pt_watch', level, pieces, 1024)
    const at = i => ({ tile: words[i], facing: words[i + 1], lit: [...tilesIn(words[i + 2], words[i + 3])] })
    return pieces.map((_, p) => Array.from({ length: BEATS }, (_, beat) => at((p * BEATS + beat) * 4)))
  },

  // Runs the search. See pt_night in main.blood for what each list means.
  night(level, pieces) {
    const words = this.call('pt_night', level, pieces, 16384)
    if (!words.length) throw new Error('The search gave no answer')
    const [verdict, route, reached, caught] = words
    const moments = words.slice(4).map(word => ({
      tile: word & 63,
      from: (word >> 6) & 63,
      loot: ((word >> 12) & 1) === 1,
      seen: ((word >> 13) & 1) === 1,
      beat: word >>> 16,
    }))
    return {
      secure: verdict === 1,
      route: moments.slice(0, route),
      reached: moments.slice(route, route + reached),
      caught: moments.slice(route + reached, route + reached + caught),
    }
  },
}

function pack({ kind, tile, facing }) {
  return kind | (tile << 4) | (facing << 12)
}

function unpack(word) {
  return { kind: word & 15, tile: (word >> 4) & 255, facing: word >> 12 }
}

function tilesIn(low, high) {
  const tiles = new Set()
  for (let tile = 0; tile < 64; tile++) {
    const half = tile < 32 ? low : high
    if ((half >>> (tile % 32)) & 1) tiles.add(tile)
  }
  return tiles
}
