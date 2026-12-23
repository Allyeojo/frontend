import { test } from 'node:test'
import assert from 'node:assert/strict'
import { createPinia, setActivePinia } from 'pinia'
import { useExploreTray } from '../src/stores/exploreTray.js'
import { useExploreSchedule } from '../src/pages/explore/useExploreSchedule.js'

function fullTray() {
  setActivePinia(createPinia())
  const tray = useExploreTray()
  tray.places = []
  for (let id = 1; id <= 6; id++) tray.toggle({ id, region: 'seoul', minutes: 60 })
  return tray
}

test('moving a stop keeps intermediate stops in order and rejects out-of-bounds moves', () => {
  const tray = fullTray()
  tray.move(0, 3)
  tray.move(5, 6)
  tray.move(0, -1)
  assert.deepEqual(
    tray.places.map((p) => p.id),
    [2, 3, 4, 1, 5, 6],
  )
})

test('replacement at capacity keeps the slot, count and region', () => {
  const tray = fullTray()
  assert.equal(tray.replace(2, { id: 7, region: 'busan' }), false)
  assert.equal(tray.replace(2, tray.places[0]), false)
  assert.equal(tray.replace(2, { id: 7, region: 'seoul', minutes: 45 }), true)
  assert.deepEqual(
    tray.places.map((p) => p.id),
    [1, 7, 3, 4, 5, 6],
  )
})

function course() {
  return {
    mode: 'ai',
    days: [0, 1].map((i) => ({
      date: '2027-01-0' + (i + 1),
      places: [1, 2, 3, 4].map((n) => ({ id: 'p' + (i * 4 + n), region: 'seoul', minutes: 60 })),
    })),
  }
}
const request = { days: 2, region: 'seoul' }

test('a multi-day preview keeps all stops and cancellation restores the original notes', () => {
  const tray = fullTray()
  tray.day.notes[1] = 'original'
  tray.previewCourse(course(), request)
  assert.equal(tray.total, 8)
  tray.day.notes.p1 = 'first'
  tray.plan.index = 1
  assert.equal(tray.places[0].id, 'p5')
  assert.equal(tray.replace('p5', tray.plan.days[0].places[0]), false)
  tray.move(0, 2)
  tray.plan.index = 0
  assert.equal(tray.day.notes.p1, 'first')
  tray.discardCourse()
  assert.equal(tray.total, 6)
  assert.equal(tray.day.notes[1], 'original')
})

test('an invalid response never replaces the schedule, and applied edits survive a retry', () => {
  const tray = fullTray()
  const invalid = course()
  invalid.days[1].places[0].id = 'p1'
  assert.throws(() => tray.previewCourse(invalid, request))
  assert.equal(tray.total, 6)
  tray.previewCourse(course(), request)
  tray.plan.index = 1
  tray.day.stays.p5 = 45
  tray.applyCourse()
  tray.previewCourse(course(), request)
  tray.discardCourse()
  assert.equal(tray.day.stays.p5, 45)
  assert.equal(tray.total, 8)
})

test('only generated courses retain model text in the preview', () => {
  const tray = fullTray()
  const explanation = '요청하신 실내 코스로 구성했어요.'
  const result = { ...course(), explanation }
  tray.previewCourse(result, request)
  assert.equal(tray.draft.explanation, explanation)
  tray.previewCourse({ ...result, mode: 'basic', notice: 'AI 요청 실패' }, request)
  assert.equal(tray.draft.explanation, null)
  assert.equal(tray.draft.notice, 'AI 요청 실패')
})

test('adding a recommendation targets its actual date and does not overwrite existing dates', async () => {
  setActivePinia(createPinia())
  const tray = useExploreTray()
  tray.plan.index = 0
  tray.plan.region = ''
  tray.plan.days = [{ date: '', places: [], notes: {}, stays: {} }]
  const messages = []
  const schedule = useExploreSchedule((message) => messages.push(message))
  const dates = ['2026-12-30', '2026-12-31', '2027-01-01']
  const first = { id: 'a', name: '추천 A', region: 'busan', minutes: 60 }
  const second = { ...first, id: 'b', name: '추천 B' }
  assert.equal(await schedule.addForDate(first, dates[1], dates), true)
  assert.deepEqual(
    tray.plan.days.map((day) => day.date),
    dates,
  )
  assert.deepEqual(
    tray.plan.days.map((day) => day.places.map((p) => p.id)),
    [[], ['a'], []],
  )
  assert.equal(await schedule.addForDate(second, '2027-01-02', dates), false)
  assert.ok(messages.at(-1).includes('해당 날짜'))
  assert.equal(await schedule.addForDate(second, dates[2], dates), true)
  assert.deepEqual(
    tray.plan.days.map((day) => day.places.map((p) => p.id)),
    [[], ['a'], ['b']],
  )
})

test('variable recommendation can save more than six stops and a free-travel day', () => {
  const tray = fullTray()
  const result = {
    mode: 'ai',
    days: [
      {
        date: '2027-01-01',
        places: Array.from({ length: 9 }, (_, i) => ({
          id: 'new' + i,
          region: 'seoul',
          minutes: 45,
        })),
      },
      { date: '2027-01-02', places: [] },
    ],
  }
  tray.previewCourse(result, request)
  tray.applyCourse()
  assert.equal(tray.total, 9)
  assert.deepEqual(
    tray.plan.days.map((d) => d.places.length),
    [9, 0],
  )
})
