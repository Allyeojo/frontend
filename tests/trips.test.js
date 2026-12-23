import { test } from 'node:test'
import assert from 'node:assert/strict'
import { createMockTrips } from './fixtures/trips.js'
test('the existing result screen confirmation enforces ownership, leading vote and frozen votes', async () => {
  const { api, setMember } = setup()
  const trip = await create(api)
  const first = await api.addCandidate(trip.id, { placeId: place.id, place })
  const anotherPlace = { ...place, id: 'other' }
  await api.addCandidate(trip.id, { placeId: anotherPlace.id, place: anotherPlace })
  await api.vote(trip.id, first.id, true)
  setMember({ id: 2, displayName: '참여자' })
  await api.join({ inviteCode: trip.inviteCode })
  await assert.rejects(api.confirm(trip.id, place.id), (error) => error.status === 403)
  setMember({ id: 1, displayName: '방장' })
  await assert.rejects(api.confirm(trip.id, anotherPlace.id), (error) => error.status === 409)
  assert.equal((await api.confirm(trip.id, place.id)).status, 'CONFIRMED')
  assert.equal((await api.detail(trip.id)).confirmedPlaceId, place.id)
  assert.equal((await api.confirm(trip.id, place.id)).confirmedPlaceId, place.id)
  await assert.rejects(api.vote(trip.id, first.id, false), (error) => error.status === 409)
})
test('a queued browser lock cannot commit as a previous account', async () => {
  let member = { id: 1, displayName: '처음 계정' }
  let execute
  let writes = 0
  const api = createMockTrips({
    storage: {
      getItem: () => null,
      setItem: () => {
        writes++
      },
    },
    getMember: () => member,
    delay: 0,
    locks: {
      request: (_, callback) => {
        execute = callback
        return new Promise((resolve, reject) => {
          queueMicrotask(() => {
            member = { id: 2 }
            try {
              resolve(execute())
            } catch (error) {
              reject(error)
            }
          })
        })
      },
    },
  })
  await assert.rejects(create(api), (error) => error.status === 401)
  assert.equal(writes, 0)
})
const place = {
  id: '100',
  title: '테스트 관광지',
  areaCode: '6',
  contentTypeId: '12',
  latitude: 35.1,
  longitude: 129.1,
}
function setup() {
  const values = new Map()
  let member = { id: 1, displayName: '방장' }
  const api = createMockTrips({
    storage: { getItem: (key) => values.get(key), setItem: (key, value) => values.set(key, value) },
    getMember: () => member,
    delay: 0,
    locks: null,
  })
  return {
    api,
    setMember: (value) => {
      member = value
    },
  }
}
const create = (api) =>
  api.create({ title: '함께 부산 여행', areaCode: '6', travelDate: '2026-12-19' })
test('two users create/join, propose, vote/cancel; duplicate actions are idempotent', async () => {
  const { api, setMember } = setup()
  const trip = await create(api)
  await api.addCandidate(trip.id, { placeId: place.id, place, reason: '함께 가고 싶어요' })
  setMember({ id: 2, displayName: '친구' })
  await api.join({ inviteCode: trip.inviteCode.toLowerCase() })
  await api.join({ inviteCode: trip.inviteCode })
  assert.equal((await api.members(trip.id)).totalCount, 2)
  assert.equal((await api.detail(trip.id)).inviteCode, null)
  const candidate = (await api.candidates(trip.id)).items[0]
  await api.vote(trip.id, candidate.id, true)
  await api.vote(trip.id, candidate.id, true)
  assert.equal((await api.candidates(trip.id)).items[0].voteCount, 1)
  setMember({ id: 1, displayName: '방장' })
  assert.equal((await api.candidates(trip.id)).items[0].myVoted, false)
  await api.vote(trip.id, candidate.id, true)
  setMember({ id: 2, displayName: '친구' })
  const result = await api.vote(trip.id, candidate.id, false)
  assert.deepEqual(result, { candidateId: candidate.id, voteCount: 1, myVoted: false })
  assert.equal((await api.vote(trip.id, candidate.id, false)).voteCount, 1)
})
test('non-members cannot read or vote, and only owner/proposer can delete', async () => {
  const { api, setMember } = setup()
  const trip = await create(api)
  const candidate = await api.addCandidate(trip.id, { placeId: place.id, place, reason: '' })
  setMember({ id: 2, displayName: '다른 사용자' })
  await assert.rejects(api.detail(trip.id), (error) => error.status === 403)
  await assert.rejects(api.vote(trip.id, candidate.id, true), (error) => error.status === 403)
  await api.join({ inviteCode: trip.inviteCode })
  await assert.rejects(api.removeCandidate(trip.id, candidate.id), (error) => error.status === 403)
  setMember({ id: 1, displayName: '방장' })
  await api.removeCandidate(trip.id, candidate.id)
  assert.equal((await api.candidates(trip.id)).totalCount, 0)
})
test('duplicates, unknown invites, invalid dates and logged-out access report errors', async () => {
  const { api, setMember } = setup()
  const trip = await create(api)
  await api.addCandidate(trip.id, { placeId: place.id, place })
  await assert.rejects(
    api.addCandidate(trip.id, { placeId: place.id, place }),
    (error) => error.status === 409,
  )
  await assert.rejects(api.join({ inviteCode: 'NOPE' }), (error) => error.status === 404)
  await assert.rejects(
    api.create({ title: '여행', areaCode: '6', travelDate: '2026-02-31' }),
    (error) => error.status === 400,
  )
  setMember(null)
  await assert.rejects(api.list(), (error) => error.status === 401)
})
test('pagination has no fixed total cap and all candidates remain available', async () => {
  const { api } = setup()
  const trip = await create(api)
  for (let i = 0; i < 45; i++)
    await api.addCandidate(trip.id, { placeId: String(i), place: { ...place, id: String(i) } })
  assert.equal((await api.candidates(trip.id)).totalCount, 45)
  assert.equal((await api.candidates(trip.id, { page: 3, size: 20 })).items.length, 5)
})
test('corrupt mock storage is reported without overwriting data', async () => {
  let writes = 0
  const api = createMockTrips({
    storage: {
      getItem: () => '{bad',
      setItem: () => {
        writes++
      },
    },
    getMember: () => ({ id: 1 }),
    delay: 0,
  })
  await assert.rejects(api.list(), (error) => error.status === 500)
  assert.equal(writes, 0)
})
