import test from 'node:test'
import assert from 'node:assert/strict'
import { nearbyCourse, travelRadius, walkingMinutes } from '../src/pages/explore/nearbyCourse.js'
const point = (id, lng) => ({ id, lat: 37, lng: 127 + lng })
const picks = [point('far', 0.33), point('a', 0.01), point('b', 0.012), point('c', 0.015)]
const ids = new Set(picks.map((p) => p.id))
test('walking bounds both the first leg and all later pairs, car retains the wider range', () => {
  const origin = point('start', 0)
  const near = point('near', 0.0086),
    far = point('far', 0.0088),
    opposite = point('opposite', -0.0086)
  assert.equal(walkingMinutes(origin, near), 15)
  assert.equal(walkingMinutes(origin, far), 16)
  const pool = [near, far, opposite]
  assert.deepEqual(nearbyCourse(pool, new Set(), origin, travelRadius('walk')), [near])
  assert.equal(nearbyCourse(pool, new Set(), origin, travelRadius('car')).length, 3)
})
test('prefer a compact AI group over an isolated first result', () => {
  assert.deepEqual(
    nearbyCourse([...picks, picks[1]], ids).map((p) => p.id),
    ['a', 'b', 'c'],
  )
})
test('bound both distance to the last stop and distances within the group', () => {
  const origin = point('start', 0)
  const rows = nearbyCourse([...picks, point('other', -0.018)], ids, origin)
  assert.deepEqual(
    rows.map((p) => p.id),
    ['a', 'b', 'c'],
  )
  assert.deepEqual(nearbyCourse([picks[0]], ids, origin), [])
})
