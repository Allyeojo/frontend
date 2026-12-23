const key = 'haru.loginDraft'
const lifetime = 30 * 60 * 1000

function read() {
  try {
    const draft = JSON.parse(sessionStorage.getItem(key))
    if (draft && draft.expires > Date.now()) return draft
    sessionStorage.removeItem(key)
  } catch {
    // Session storage may be unavailable.
  }
  return null
}

export function loginWithDraft(router, route, owner, input) {
  const token = crypto.randomUUID()
  const next = router.resolve({
    path: route.path,
    query: { ...route.query, draft: token },
  }).fullPath
  sessionStorage.setItem(
    key,
    JSON.stringify({ owner, token, next, input, expires: Date.now() + lifetime }),
  )
  return router.push({ path: '/login', query: { next } })
}

export function bindLoginDraft(next, memberId) {
  const draft = read()
  if (draft?.next !== next || !memberId) return
  try {
    if (draft.owner && draft.owner !== memberId) sessionStorage.removeItem(key)
    else
      sessionStorage.setItem(key, JSON.stringify({ ...draft, owner: memberId, authorized: true }))
  } catch {
    // Authentication can proceed even when recovery storage is unavailable.
  }
}

export function restoredLoginDraft(route, memberId) {
  const draft = read()
  if (memberId && draft?.authorized && draft.owner === memberId && draft.next === route.fullPath)
    return draft.input
}

export function clearLoginDraft(route, memberId) {
  const draft = read()
  if (!memberId || draft?.owner !== memberId || draft.token !== route.query.draft) return
  try {
    sessionStorage.removeItem(key)
  } catch {
    // Saving already succeeded.
  }
}
