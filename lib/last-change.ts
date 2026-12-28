const KEY = "unwise-last-change"

/** When this phone last changed something on the server. */
export const lastChange = {
  get: () => {
    try {
      return Number(localStorage.getItem(KEY)) || 0
    } catch {
      return 0
    }
  },
  set: () => {
    try {
      localStorage.setItem(KEY, String(Date.now()))
    } catch {
      // Private windows can refuse storage, but then nothing else is stored either.
    }
  },
}
