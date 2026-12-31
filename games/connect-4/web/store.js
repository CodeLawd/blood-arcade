// Remembers settings between visits. Storage can be blocked, and the game must work without it.

const store = {
  read(key) {
    try {
      return JSON.parse(localStorage.getItem(`smirk-${key}`))
    } catch {
      return null
    }
  },
  write(key, value) {
    try {
      localStorage.setItem(`smirk-${key}`, JSON.stringify(value))
    } catch {
      // Not saved; nothing else depends on it.
    }
  },
}
