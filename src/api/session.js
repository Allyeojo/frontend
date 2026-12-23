const KEY = 'enjoytrip.tokens'
export function createSession(storage) {
  let tokens = null
  let epoch = 0
  let generation = 0
  const listeners = new Set()
  try {
    const saved = JSON.parse(storage?.getItem(KEY) ?? 'null')
    if (typeof saved?.accessToken === 'string' && typeof saved?.refreshToken === 'string')
      tokens = saved
  } catch {
    /* Storage may be disabled. */
  }
  return {
    get tokens() {
      return tokens
    },
    get epoch() {
      return epoch
    },
    get generation() {
      return generation
    },
    set(value, rotated = false) {
      tokens = value ? { accessToken: value.accessToken, refreshToken: value.refreshToken } : null
      epoch++
      if (!rotated) generation++
      try {
        if (tokens) storage?.setItem(KEY, JSON.stringify(tokens))
        else storage?.removeItem(KEY)
      } catch {
        /* Keep this page's in-memory session. */
      }
      listeners.forEach((listener) => listener(tokens))
    },
    subscribe(listener) {
      listeners.add(listener)
      return () => listeners.delete(listener)
    },
  }
}
let storage
try {
  storage = globalThis.sessionStorage
} catch {
  /* Private browser. */
}
export const session = createSession(storage)
