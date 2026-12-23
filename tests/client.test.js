import { test } from 'node:test'
import assert from 'node:assert/strict'
import { createSession } from '../src/api/session.js'
import { createApiClient } from '../src/api/client.js'
test('a second 401 after refresh stops after one retry and clears auth', async () => {
  let count = 0
  const { client, session } = setup(async (url) => {
    count++
    return url.endsWith('/refresh')
      ? response(tokens('new'))
      : response({ message: 'not authorized' }, 401)
  })
  await assert.rejects(client.request('/api/members/me'), /not authorized/)
  assert.equal(count, 3)
  assert.equal(session.tokens, null)
})
test('temporary refresh failure preserves the stored tokens', async () => {
  const { client, session } = setup(async (url) =>
    response(
      { message: url.endsWith('/refresh') ? 'temporarily unavailable' : 'expired' },
      url.endsWith('/refresh') ? 503 : 401,
    ),
  )
  await assert.rejects(client.request('/api/members/me'), /temporarily unavailable/)
  assert.equal(session.tokens.accessToken, 'access-old')
})
test('network failure is reported without clearing auth', async () => {
  const { client, session } = setup(async () => {
    throw new TypeError('network')
  })
  await assert.rejects(client.request('/api/members/me'), /서버에 연결/)
  assert.equal(session.tokens.accessToken, 'access-old')
})
test('an old successful response is discarded after another user logs in', async () => {
  let release
  const { client, session } = setup(async () => {
    await new Promise((resolve) => {
      release = resolve
    })
    return response({ id: 1 })
  })
  const pending = client.request('/api/members/me')
  session.set(tokens('another-user'))
  release()
  await assert.rejects(pending, /로그인 상태/)
  assert.equal(session.tokens.accessToken, 'access-another-user')
})
const response = (body, status = 200) =>
  new Response(body === null ? null : JSON.stringify(body), {
    status,
    headers: { 'Content-Type': 'application/json' },
  })
const tokens = (label) => ({ accessToken: 'access-' + label, refreshToken: 'refresh-' + label })
function setup(fetcher) {
  const session = createSession()
  session.set(tokens('old'))
  return { session, client: createApiClient({ session, fetcher }) }
}

test('parallel 401 responses share one refresh and rotate both tokens', async () => {
  let refreshes = 0
  const { session, client } = setup(async (url, options) => {
    if (url === '/api/auth/refresh') {
      refreshes++
      assert.equal(options.headers.Authorization, undefined)
      assert.equal(options.headers['Refresh-Token'], 'refresh-old')
      await new Promise((resolve) => setTimeout(resolve, 10))
      return response(tokens('new'))
    }
    return options.headers.Authorization === 'Bearer access-new'
      ? response({ ok: true })
      : response({ message: 'expired' }, 401)
  })
  const values = await Promise.all([
    client.request('/api/members/me'),
    client.request('/api/trips'),
  ])
  assert.deepEqual(values, [{ ok: true }, { ok: true }])
  assert.equal(refreshes, 1)
  assert.equal(session.tokens.refreshToken, 'refresh-new')
})
test('a rejected refresh clears the session and does not loop', async () => {
  let calls = 0
  const { session, client } = setup(async () => {
    calls++
    return response({ message: 'expired' }, 401)
  })
  await assert.rejects(client.request('/api/members/me'), /expired/)
  assert.equal(calls, 2)
  assert.equal(session.tokens, null)
})
test('logout during refresh cannot restore an old session', async () => {
  let release
  let started
  const ready = new Promise((resolve) => {
    started = resolve
  })
  const { session, client } = setup(async (url) => {
    if (url.endsWith('/refresh')) {
      started()
      await new Promise((resolve) => {
        release = resolve
      })
      return response(tokens('new'))
    }
    return response({ message: 'expired' }, 401)
  })
  const pending = client.request('/api/members/me')
  await ready
  session.set(null)
  release()
  await assert.rejects(pending, /로그인 상태/)
  assert.equal(session.tokens, null)
})
test('an old failed request never retries using a different logged-in user', async () => {
  let release
  const { session, client } = setup(async () => {
    await new Promise((resolve) => {
      release = resolve
    })
    return response({}, 401)
  })
  const pending = client.request('/api/members/me')
  session.set(tokens('another-user'))
  release()
  await assert.rejects(pending, /로그인 상태/)
  assert.equal(session.tokens.accessToken, 'access-another-user')
})
test('public auth requests omit bearer tokens and preserve backend messages', async () => {
  const { client } = setup(async (_, options) => {
    assert.equal(options.credentials, 'omit')
    assert.equal(options.headers.Authorization, undefined)
    return response({ message: '이미 사용 중인 아이디입니다.' }, 409)
  })
  await assert.rejects(
    client.request('/api/auth/register', { auth: false, method: 'POST', body: {} }),
    /이미 사용/,
  )
})
test('204 succeeds; a HTML fallback is not treated as an API success', async () => {
  const { client } = setup(async (url) =>
    url === '/empty'
      ? new Response(null, { status: 204 })
      : new Response('<html>', { headers: { 'Content-Type': 'text/html' } }),
  )
  assert.equal(await client.request('/empty'), null)
  await assert.rejects(client.request('/html'), /JSON 응답/)
})
