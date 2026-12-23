import { ApiError } from './errors.js'
import { session } from './session.js'

export function createApiClient({
  session,
  fetcher = (...args) => fetch(...args),
  baseUrl = '',
  timeout = 15000,
  refreshAction,
}) {
  let refreshing = null
  async function send(path, { body, headers = {}, signal, ...options } = {}) {
    const controller = new AbortController()
    const abort = () => controller.abort(signal?.reason)
    if (signal?.aborted) abort()
    else signal?.addEventListener('abort', abort, { once: true })
    const timer = setTimeout(() => controller.abort(), timeout)
    try {
      const response = await fetcher(baseUrl + path, {
        ...options,
        credentials: 'omit',
        signal: controller.signal,
        headers: {
          Accept: 'application/json',
          ...(body === undefined ? {} : { 'Content-Type': 'application/json' }),
          ...headers,
        },
        body: body === undefined ? undefined : JSON.stringify(body),
      })
      const json = response.headers.get('content-type')?.includes('application/json')
      let data = null
      if (response.status !== 204 && json) {
        try {
          data = await response.json()
        } catch {
          throw new ApiError('서버 응답을 읽을 수 없습니다.', response.status)
        }
      }
      if (!response.ok)
        throw new ApiError(
          data?.message || `요청에 실패했습니다. (${response.status})`,
          response.status,
          data,
        )
      if (response.status !== 204 && !json)
        throw new ApiError(
          'API 서버의 JSON 응답을 받지 못했습니다. 서버 주소를 확인해 주세요.',
          502,
        )
      return data
    } catch (error) {
      if (error instanceof ApiError) throw error
      if (signal?.aborted) throw new DOMException('요청 취소', 'AbortError')
      if (controller.signal.aborted)
        throw new ApiError('응답 시간이 초과되었습니다. 다시 시도해 주세요.')
      throw new ApiError('서버에 연결할 수 없습니다. 잠시 후 다시 시도해 주세요.')
    } finally {
      clearTimeout(timer)
      signal?.removeEventListener('abort', abort)
    }
  }
  async function refresh() {
    if (refreshing) return refreshing
    const current = session.tokens
    const epoch = session.epoch
    if (!current?.refreshToken) throw new ApiError('다시 로그인해 주세요.', 401)
    const pending = (async () => {
      try {
        const data = await send('/api/auth/refresh', {
          method: 'POST',
          headers: { 'Refresh-Token': current.refreshToken },
        })
        if (session.epoch !== epoch)
          throw new ApiError('로그인 상태가 변경되었습니다. 다시 시도해 주세요.', 401)
        if (!data?.accessToken || !data?.refreshToken)
          throw new ApiError('인증 응답이 올바르지 않습니다.', 502)
        session.set(data, true)
        return data
      } catch (error) {
        if (session.epoch === epoch && [400, 401].includes(error.status)) session.set(null)
        throw error
      }
    })()
    refreshing = pending
    try {
      return await pending
    } finally {
      if (refreshing === pending) refreshing = null
    }
  }
  async function request(path, { auth = true, ...options } = {}, retry = true) {
    const sent = auth ? session.tokens?.accessToken : null
    const epoch = session.epoch
    const generation = session.generation
    try {
      const data = await send(path, {
        ...options,
        headers: { ...options.headers, ...(sent ? { Authorization: `Bearer ${sent}` } : {}) },
      })
      if (sent && session.generation !== generation)
        throw new ApiError('로그인 상태가 변경되었습니다. 다시 시도해 주세요.', 401)
      return data
    } catch (error) {
      if (error.status !== 401 || !auth || !sent) throw error
      if (session.generation !== generation)
        throw new ApiError('로그인 상태가 변경되었습니다. 다시 시도해 주세요.', 401)
      if (retry) {
        // Reuse a concurrent refresh; never retry an old user's request as a new user.
        if (session.epoch !== epoch && !session.tokens) throw error
        if (session.tokens?.accessToken === sent)
          await (refreshAction ? refreshAction() : refresh())
        if (session.generation !== generation)
          throw new ApiError('로그인 상태가 변경되었습니다. 다시 시도해 주세요.', 401)
        if (!session.tokens) throw error
        return request(path, { ...options, auth }, false)
      }
      if (session.tokens?.accessToken === sent) session.set(null)
      throw error
    }
  }
  return { request, refresh }
}
export const api = createApiClient({
  session,
  baseUrl: import.meta.env?.VITE_SPRING_API_ORIGIN || '',
})
