// Talks to the Blood module. Every rule and the search for a perfect heist happen in there; see
// main.blood. The night is a list of words that this side reads but never works out itself.

const LEVELS = 6
const WAIT = 4
const [GUARD, LOOKOUT, SLEEPER, CAMERA] = [1, 2, 3, 4]
const [BLOCKED, FINE, CAUGHT, AWAY, SEEN] = [0, 1, 2, 3, 4]
const ALARM = 5 // steps out of sight that it takes to lose the guards

const Rules = {
  async load() {
    const bytes = Uint8Array.from(atob('__WASM__'), char => char.charCodeAt(0))
    const { instance } = await WebAssembly.instantiate(bytes)
    this.wasm = instance.exports
    this.wasm.__wasm_call_ctors?.()
  },

  // Calls an export. A list in `inputs` is passed through Wasm memory; the answer is read back
  // from there too, as at most `room` words.
  call(name, room, ...inputs) {
    const { wasm } = this
    const buffers = []
    const reserve = words => {
      const at = wasm.blood_alloc(words * 4, 16) >>> 0
      buffers.push([at, words * 4])
      return at
    }
    const args = inputs.flatMap(input => {
      if (!Array.isArray(input)) return [input]
      const at = reserve(input.length)
      new Uint32Array(wasm.memory.buffer, at, input.length).set(input)
      return [at, input.length]
    })
    const output = reserve(room)
    const count = wasm[name](...args, output, room) >>> 0
    // Memory may have grown during the call, so look at it afresh.
    const words = [...new Uint32Array(wasm.memory.buffer, output, count)]
    for (const [at, size] of buffers) wasm.blood_free(at, size)
    return words
  },

  place(level) {
    const [width, height, count, ...rest] = this.call('pt_place', 256, level)
    return {
      width, height,
      kinds: rest.slice(0, count),
      marks: rest.slice(count).map(code => String.fromCharCode(code)),
    }
  },

  start(level) {
    return this.call('pt_start', 32, level)
  },

  // What one step does: { outcome, by, thief }. `by` is the watcher who saw or caught it, or -1.
  step(level, thief, choice) {
    const [outcome, by, ...after] = this.call('pt_step', 32, level, thief, choice)
    return { outcome, by: by - 1, thief: after }
  },

  // Each watcher as { awake, tile, facing, reach }, now or one beat later.
  look(level, thief, later = false) {
    const words = this.call('pt_look', 64, level, thief, later ? 1 : 0)
    return Array.from({ length: words.length / 4 }, (_, i) => {
      const [awake, tile, facing, reach] = words.slice(i * 4)
      return { awake: awake === 1, tile, facing, reach }
    })
  },

  // The shortest way to finish from here as a list of steps, or null when there is provably none.
  // In a chase it is the shortest way to lose the guards.
  advise(level, thief) {
    const [verdict, ...steps] = this.call('pt_advise', 1024, level, thief)
    if (!verdict) throw new Error('The search gave no answer')
    return verdict === 1 ? steps : null
  },
}

// Names for the words. `alarm` counts down while the guards look for the thief. `crew` tells which of
// them have left their rounds.
function read(thief) {
  const [tile, beat, loot, key, pan, panGone, outage, cold, alarm, , , ...crew] = thief
  return { tile, beat, loot: !!loot, key: !!key, pan: !!pan, panGone: !!panGone, outage, cold, alarm, crew }
}
