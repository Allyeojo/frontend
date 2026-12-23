import test from 'node:test'
import assert from 'node:assert/strict'
import { shortestRoute, unpack, pack, dateAt } from '../src/pages/explore/dayRoute.js'
const points = [1, 3, 0, 2].map((lng) => ({ id: String(lng), lat: 0, lng }))
test('shortest open path supports fixed start without mutating input', () => {
  const path = shortestRoute(points)
  assert.equal(path[0], points[0])
  assert.deepEqual(
    path.map((p) => p.lng),
    [1, 0, 2, 3],
  )
  assert.equal(
    shortestRoute(points, false).reduce(
      (sum, p, i, a) => sum + (i ? Math.abs(p.lng - a[i - 1].lng) : 0),
      0,
    ),
    3,
  )
  assert.equal(shortestRoute([{}]), null)
  assert.deepEqual(
    points.map((p) => p.lng),
    [1, 3, 0, 2],
  )
})
test('saved dates, order and notes survive edits, removed IDs are cleaned', () => {
  const plan = {
    ids: ['1', '3', '0'],
    visitDates: { 3: '2028-03-01' },
    startDate: '2028-02-28',
    endDate: '2028-03-01',
    notes: { 1: 'keep', 0: 'remove' },
    stays: { 0: 55, 3: 40 },
  }
  const days = unpack(plan, new Map(points.map((p) => [p.id, p])))
  assert.equal(days[1].date, '2028-02-29')
  assert.equal(days[1].places.length, 0)
  days[0].places.pop()
  const payload = pack(plan, days)
  assert.deepEqual(payload.ids, ['1', '3'])
  assert.deepEqual(payload.stays, { 3: 40 })
  assert.deepEqual(payload.notes, { 1: 'keep' })
  assert.equal(payload.visitDates['3'], '2028-03-01')
  assert.equal(dateAt('', 1), '')
})

test('larger variable-length days can be reordered without factorial enumeration', () => {
  const pts = Array.from({ length: 12 }, (_, i) => ({
    id: String(i),
    lat: 35 + i * 0.001,
    lng: 129 + (i % 3) * 0.001,
  }))
  const sorted = shortestRoute(pts)
  assert.equal(sorted[0], pts[0])
  assert.equal(new Set(sorted).size, pts.length)
})
