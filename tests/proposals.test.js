import { test } from 'node:test'
import assert from 'node:assert/strict'
import { tripsApi } from '../src/api/trips.js'
import { travelApi } from '../src/services/travelApi.js'

const room = { id: 'trip', candidates: [{ placeId: 'old' }] }

test('legacy rooms receive individual placeId requests for new candidates only', async (t) => {
  const sent = []
  t.mock.method(travelApi, 'request', async (path, method, body) => {
    assert.equal(path, '/rooms/trip/candidates')
    assert.equal(method, 'POST')
    if (!body.placeId) throw Object.assign(new Error('missing place'), { status: 404 })
    sent.push(body)
  })
  const result = await tripsApi.proposePlaces(room, ['old', 'a', 'a', 'b'], '산책')
  assert.equal(result.addedCount, 2)
  assert.deepEqual(sent, [
    { placeId: 'a', reason: '산책' },
    { placeId: 'b', reason: '산책' },
  ])
})

test('batch rooms use a single request and never replay a genuine 404', async (t) => {
  const request = t.mock.method(travelApi, 'request', async (_, method, body) => {
    assert.deepEqual(body, { placeIds: ['a', 'b'], reason: '' })
    throw Object.assign(new Error('missing place'), { status: 404 })
  })
  await assert.rejects(
    tripsApi.proposePlaces({ ...room, supportsBatchProposals: true }, ['a', 'b'], ''),
    { status: 404 },
  )
  assert.equal(request.mock.callCount(), 1)
})
