import test from 'node:test'
import assert from 'node:assert/strict'
import {
  checkDay,
  availabilityText,
  buildRecommendedDays,
  densityDescriptions,
  tripDays,
  validTravelHours,
} from '../src/pages/explore/aiItinerary.js'

test('AI availability text distinguishes pending, missing and supplied hours', () => {
  assert.equal(availabilityText(undefined), '확인 중…')
  assert.equal(availabilityText(null), '정보 미제공')
  assert.equal(availabilityText('09:00~18:00'), '09:00~18:00')
  assert.equal(availabilityText({ hours: '10:00~17:00' }), '10:00~17:00')
})

test('inclusive trip dates cross month and year boundaries', () => {
  assert.equal(tripDays('2026-12-30', '2027-01-02'), 4)
  assert.equal(tripDays('2026-12-30', '2026-12-30'), 1)
  assert.equal(tripDays('2026-12-30', '2026-12-29'), 0)
  assert.equal(tripDays('2026-02-31', '2026-03-03'), 0)
  assert.deepEqual(Object.keys(densityDescriptions), ['여유롭게', '적당히', '빼곡하게'])
})

function day(date, count, prefix = 'p') {
  const places = Array.from({ length: count }, (_, i) => ({
    id: prefix + i,
    name: '명소 ' + i,
    region: 'busan',
    category: '관광지',
    lat: 35.1,
    lng: 129.1 + i * 0.0001,
    minutes: 60,
  }))
  const timeline = [
    { placeId: null, label: '아침 식사 · 자유 선택', start: 510, end: 550, travelMinutes: 0 },
    ...places.map((p, i) => ({
      placeId: p.id,
      label: '명소 관람',
      start: 560 + i * 50,
      end: 605 + i * 50,
      travelMinutes: 5,
    })),
    { placeId: null, label: '저녁 식사 · 자유 선택', start: 1080, end: 1140, travelMinutes: 0 },
  ]
  return {
    date,
    places,
    timeline,
    centerId: places[0]?.id,
    centerName: '중심 명소',
    centerLat: 35.1,
    centerLng: 129.1,
    radiusKm: 1.5,
  }
}

test('variable-length day courses retain every validated stop and backend meal slot', () => {
  const result = {
    days: [day('2026-12-30', 9), day('2026-12-31', 3, 'b'), day('2027-01-01', 0, 'c')],
  }
  const rows = buildRecommendedDays(result, 'busan', '2026-12-30', 3, 'walk')
  assert.deepEqual(
    rows.map((d) => d.places.length),
    [9, 3, 0],
  )
  assert.deepEqual(
    rows[0].items.filter((i) => i.place).map((i) => i.place.id),
    result.days[0].places.map((p) => p.id),
  )
  assert.equal(rows[0].centerName, '중심 명소')
  assert.equal(rows[0].start, '08:30')
  assert.equal(rows[0].items[0].label, '아침 식사 · 자유 선택')
  assert.equal(rows[0].items[1].travel, '도보 약 5분')
  assert.equal(rows[0].finish, '19:00')
})

test('rejects returned places outside the day center radius', () => {
  const result = { days: [day('2026-12-30', 1)] }
  result.days[0].places[0].lng = 129.5
  assert.throws(() => buildRecommendedDays(result, 'busan', '2026-12-30', 1, 'walk'), /중심 지역/)
})

test('rejects duplicate visits and overlapping or ungrounded timeline slots', () => {
  const result = { days: [day('2026-12-30', 2), day('2026-12-31', 2)] }
  assert.throws(() => buildRecommendedDays(result, 'busan', '2026-12-30', 2, 'walk'), /시간표/)
  const one = { days: [day('2026-12-30', 2)] }
  one.days[0].timeline[2].start = 600
  assert.throws(() => buildRecommendedDays(one, 'busan', '2026-12-30', 1, 'walk'), /시간표/)
  one.days[0].timeline[2].start = 610
  one.days[0].timeline[2].placeId = 'invented'
  assert.throws(() => buildRecommendedDays(one, 'busan', '2026-12-30', 1, 'walk'), /시간표/)
})

test('timed courses enforce the daily window and show only named places', () => {
  const window = { startTime: '09:00', endTime: '12:00' }
  assert.equal(validTravelHours(window.startTime, window.endTime), true)
  assert.equal(validTravelHours('12:00', '11:00'), false)
  assert.equal(validTravelHours('12:00', '12:10'), false)
  const result = { days: [day('2026-12-30', 1)] }
  const build = () => buildRecommendedDays(result, 'busan', '2026-12-30', 1, 'walk', window)
  assert.throws(build, /시간표/)
  result.days[0].timeline = result.days[0].timeline.filter((slot) => slot.placeId)
  assert.equal(build()[0].items[0].place.id, 'p0')
  result.days[0].timeline[0].end = 721
  assert.throws(build, /시간표/)
  result.days[0].timeline = []
  result.days[0].places = []
  assert.deepEqual(build()[0].items, [])
})

test('opening, breaks, travel, closing, event dates and unknown hours', () => {
  const items = ['식당', '전시', '시장', '축제', '휴관', '미상'].map((name, i) => ({
    place: { name, id: name },
    start: '09:00',
    stay: 60,
    travelMinutes: i ? 10 : 0,
  }))
  const data = new Map([
    ['식당', { hours: '10:00~20:00' }],
    ['전시', { hours: '09:00~18:00 (브레이크 타임 11:30~13:00)' }],
    ['시장', { hours: '08:00~14:30' }],
    ['축제', { eventStartDate: '2026-12-31', eventEndDate: '2027-01-01' }],
    ['휴관', { restDate: '매주 수요일' }],
  ])
  const run = (end) => checkDay({ date: '2026-12-30', items }, data, end)
  const result = run('18:00')
  assert.deepEqual(
    result.items.map((i) => i.start),
    ['10:00', '13:00', '14:40'],
  )
  assert.match(result.note, /시장 · 영업시간 외/)
  assert.match(result.note, /축제 · 행사 기간 외/)
  assert.match(result.note, /휴관 · 휴무일/)
  assert.match(result.items.at(-1).availability, /영업시간을 확인/)
  assert.equal(
    run('10:59').items.some((i) => i.place.id === '식당'),
    false,
  )
  assert.equal(run('11:00').items[0].end, '11:00')
})

test('weekday hours, last orders and inclusive festival dates', () => {
  const day = {
    date: '2026-12-30',
    items: [{ place: { id: 'a', name: '식당' }, start: '09:00', stay: 60, travelMinutes: 0 }],
  }
  const run = (hours) =>
    checkDay(
      day,
      new Map([['a', { hours, eventStartDate: day.date, eventEndDate: day.date }]]),
      '18:00',
    ).items[0]
  assert.equal(run('평일 10:00~22:00 주말 11:00~20:00').start, '10:00')
  assert.equal(run('10:00~22:00 (라스트오더 21:00)').start, '10:00')
  assert.match(run('계절별 상이').availability, /영업시간을 확인/)
})
