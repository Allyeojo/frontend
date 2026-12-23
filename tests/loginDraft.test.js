import assert from 'node:assert/strict'
import test from 'node:test'
import { bindLoginDraft, clearLoginDraft, loginWithDraft, restoredLoginDraft } from '../src/services/loginDraft.js'

const storage = new Map()
globalThis.sessionStorage = {
  getItem: (key) => storage.get(key) ?? null,
  setItem: (key, value) => storage.set(key, value),
  removeItem: (key) => storage.delete(key),
}
const router = {
  resolve: ({ path, query }) => ({ fullPath: path + '?' + new URLSearchParams(query) }),
  push: ({ query }) => Promise.resolve({
    fullPath: query.next,
    query: Object.fromEntries(new URL(query.next, 'https://example.test').searchParams),
  }),
}

test('guest input requires the matching login, route and account and clears on save', async () => {
  const input = { name: '여행 일정' }
  const target = await loginWithDraft(router, { path: '/planner', query: {} }, null, input)
  assert.equal(restoredLoginDraft(target, 'alice'), undefined)
  bindLoginDraft('/planner', 'alice')
  assert.equal(restoredLoginDraft(target, 'alice'), undefined)
  bindLoginDraft(target.fullPath, 'alice')
  assert.deepEqual(restoredLoginDraft(target, 'alice'), input)
  assert.equal(restoredLoginDraft(target, 'bob'), undefined)
  clearLoginDraft(target, 'alice')
  assert.equal(restoredLoginDraft(target, 'alice'), undefined)
})

test('a different account cannot claim input from an expired session', async () => {
  const target = await loginWithDraft(router, { path: '/qna/id', query: {} }, 'alice', { answer: '답변' })
  bindLoginDraft(target.fullPath, 'bob')
  assert.equal(restoredLoginDraft(target, 'bob'), undefined)
  assert.equal(storage.size, 0)
})
