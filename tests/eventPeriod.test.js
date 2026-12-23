import { test } from 'node:test'
import assert from 'node:assert/strict'
import { eventPeriodStatus, isEvent } from '../src/pages/explore/eventPeriod.js'

const trip = { startDate: '2026-12-28', endDate: '2027-01-01' }
const event = (eventStartDate, eventEndDate) => ({ eventStartDate, eventEndDate })

test('event period compares the complete inclusive travel date range', () => {
  assert.equal(eventPeriodStatus(event('2026-12-01', '2026-12-27'), trip).state, 'warning')
  assert.equal(eventPeriodStatus(event('2027-01-02', '2027-01-04'), trip).state, 'warning')
  assert.equal(eventPeriodStatus(event('2026-12-27', '2026-12-28'), trip).state, 'available')
  assert.equal(eventPeriodStatus(event('2027-01-01', '2027-01-03'), trip).state, 'available')
})

test('events overlapping the trip but missing the selected Day get a warning', () => {
  const dates = event('2026-12-30', '2026-12-31')
  assert.match(eventPeriodStatus(dates, trip, '2026-12-28').label, /선택한 Day/)
  assert.equal(eventPeriodStatus(dates, trip, '2026-12-31').state, 'available')
})

test('unknown or invalid dates do not incorrectly reject a place', () => {
  assert.equal(eventPeriodStatus(undefined, trip).state, 'pending')
  assert.equal(eventPeriodStatus(null, trip).state, 'unknown')
  assert.equal(eventPeriodStatus(event('2026-02-30', '2026-03-01'), trip).state, 'unknown')
  assert.equal(eventPeriodStatus(event('2026-12-31', '2026-12-30'), trip).state, 'unknown')
  assert.equal(eventPeriodStatus(event('2026-12-30', '2026-12-31'), null).state, 'unknown')
  assert.equal(isEvent({ source: { category: '공연' } }), true)
  assert.equal(isEvent({ category: '관광지' }), false)
})
