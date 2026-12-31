// Remembers settings between visits. Storage can be blocked, and the game must work without it.

const store = {
  read(key) {
    try {
      return JSON.parse(localStorage.getItem(`smirk-${key}`))
    } catch {
      return null
    }
  },
  /** The lobby shows this line on the game's cabinet. */
  tellLobby(text) {
    try {
      localStorage.setItem('arcade-connect-4', text)
    } catch {
      // As below.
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
