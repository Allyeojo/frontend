export function createTravelApi(baseUrl, request = fetch, onAccessError) {
  async function json(path, method = 'GET', body, signal, redirectOnUnauthorized = true) {
    const origin = globalThis.location?.href
    const response = await request(baseUrl.replace(/\/+$/, '') + path, {
      method,
      signal,
      ...(path === '/session/google' || path === '/members/me?optional=true'
        ? { cache: 'no-store' }
        : {}),
      credentials: 'include',
      headers: body
        ? { 'Content-Type': 'application/json', Accept: 'application/json' }
        : { Accept: 'application/json' },
      body: body ? JSON.stringify(body) : undefined,
    })
    if (!response.ok) {
      const error = await response.json().catch(() => ({}))
      const failure = new Error(
        error.message || '서버 요청에 실패했습니다. (' + response.status + ')',
      )
      failure.status = response.status
      if (
        (redirectOnUnauthorized || response.status !== 401) &&
        origin === globalThis.location?.href &&
        path !== '/session' &&
        path !== '/session/google' &&
        path !== '/members/me' &&
        path !== '/members/me?optional=true'
      ) {
        onAccessError?.(response.status)
      }
      throw failure
    }
    const text = await response.text()
    return text ? JSON.parse(text) : null
  }
  return {
    request: json,
    options: () => json('/catalog/options'),
    searchPlaces: (region, category, page, signal, filters = {}) => {
      const query = new URLSearchParams({ page: String(page) })
      for (const [key, value] of Object.entries(filters)) if (value) query.set(key, value)
      if (region) query.set('region', region)
      if (category && category !== '전체') query.set('category', category)
      return json('/tourism/places?' + query, 'GET', undefined, signal)
    },
    regionPlaces: (region) => json('/catalog?' + new URLSearchParams({ region })),
    placesById: (ids) => json('/catalog/places?' + new URLSearchParams({ ids: ids.join(',') })),
    rooms: () => json('/rooms'),
    confirm: (room, placeId) =>
      json('/rooms/' + encodeURIComponent(room.id) + '/confirmation', 'PUT', { placeId }),
    plans: () => json('/plans'),
    deletePlan: (id) => json('/plans/' + encodeURIComponent(id), 'DELETE'),
    savePlan: ({ id, ...plan }, redirectOnUnauthorized = true) =>
      id
        ? json('/plans/' + encodeURIComponent(id), 'PUT', plan, undefined, redirectOnUnauthorized)
        : json('/plans', 'POST', plan, undefined, redirectOnUnauthorized),
    recommend: (criteria) => json('/recommendations', 'POST', criteria, undefined, false),
    generateCourse: (criteria, signal) =>
      json('/recommendations/course', 'POST', criteria, signal, false),
    chat: (question, history, signal) => json('/chat', 'POST', { question, history }, signal),
  }
}
const base = import.meta.env?.VITE_API_BASE_URL?.trim()
export const travelApi = createTravelApi(base || '/api', fetch, (status) => {
  if (status === 401 || status === 403)
    window.dispatchEvent(new CustomEvent('travel-access-error', { detail: status }))
})
