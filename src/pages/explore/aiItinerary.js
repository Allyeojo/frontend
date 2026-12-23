import { meters, dayCapacity, tripCapacity } from '../../stores/exploreTray.js'
import { eventPeriodStatus, isEvent } from './eventPeriod.js'
import { dateAt } from './dayRoute.js'
import { mapAttractions } from '../../services/attractionAdapter.js'

export const densityDescriptions = {
  여유롭게: '한 장소에서 충분히 머물고 휴식·산책 시간을 넉넉하게',
  적당히: '관광과 식사, 휴식의 균형을 맞춰 둘러보기',
  빼곡하게: '가까운 명소를 더 둘러보되 이동과 식사 시간은 확보',
}

export function tripDays(start, end) {
  if (![start, end].every((d) => /^\d{4}-\d{2}-\d{2}$/.test(d || ''))) return 0
  const a = Date.parse(start),
    b = Date.parse(end)
  if (
    !Number.isFinite(a) ||
    !Number.isFinite(b) ||
    dateAt(start, 0) !== start ||
    dateAt(end, 0) !== end
  )
    return 0
  return 1 + (b - a) / 86400000
}

const clock = (minutes) =>
  String(Math.floor(minutes / 60)).padStart(2, '0') + ':' + String(minutes % 60).padStart(2, '0')
const timeMinutes = (time) => Number(time.slice(0, 2)) * 60 + Number(time.slice(3))

export function validTravelHours(start, end) {
  const time = /^(?:[01]\d|2[0-3]):[0-5]\d$/
  return (
    typeof start === 'string' &&
    typeof end === 'string' &&
    time.test(start) &&
    time.test(end) &&
    timeMinutes(end) - timeMinutes(start) >= 15
  )
}

export function availabilityText(value) {
  if (value === undefined) return '확인 중…'
  return (typeof value === 'string' ? value : value?.hours) || '정보 미제공'
}

export function buildRecommendedDays(result, region, startDate, days, transport, window) {
  const seen = new Set()
  const invalid = () =>
    new Error('중심 지역 또는 추천 시간표를 확인할 수 없어요. 최신 백엔드에서 다시 추천해 주세요.')
  if (!Array.isArray(result?.days) || result.days.length !== days) throw invalid()
  const start = window ? timeMinutes(window.startTime) : 0
  const end = window ? timeMinutes(window.endTime) : 1440
  return result.days.map((day, index) => {
    const center = { lat: day.centerLat, lng: day.centerLng }
    if (
      day.date !== dateAt(startDate, index) ||
      !day.centerName ||
      !Number.isFinite(day.radiusKm) ||
      day.radiusKm <= 0 ||
      !Number.isFinite(center.lat) ||
      !Number.isFinite(center.lng) ||
      !Array.isArray(day.places) ||
      day.places.length > dayCapacity ||
      !Array.isArray(day.timeline) ||
      (!window && !day.timeline.length) ||
      day.places.some((p) => {
        if (
          !p?.id ||
          p.region !== region ||
          seen.has(p.id) ||
          meters(center, p) > day.radiusKm * 1000 + 1
        )
          return true
        seen.add(p.id)
        return false
      }) ||
      seen.size > tripCapacity
    )
      throw invalid()
    const places = mapAttractions(day.places)
    if (places.some((p, i) => i > 0 && meters(places[i - 1], p) > day.radiusKm * 1000 + 1))
      throw invalid()
    const placeMap = new Map(places.map((p) => [p.id, p]))
    let lastEnd = start
    const ordered = []
    const items = day.timeline.map((slot) => {
      if (
        !slot.label ||
        !Number.isInteger(slot.start) ||
        !Number.isInteger(slot.end) ||
        slot.start < lastEnd ||
        slot.end <= slot.start ||
        slot.end > end ||
        (window && slot.placeId == null) ||
        !Number.isInteger(slot.travelMinutes) ||
        slot.travelMinutes < 0 ||
        slot.start - lastEnd < slot.travelMinutes
      )
        throw invalid()
      lastEnd = slot.end
      const place = slot.placeId == null ? null : placeMap.get(slot.placeId)
      if (slot.placeId != null && !place) throw invalid()
      if (place) ordered.push(place.id)
      return {
        place,
        label: slot.label,
        activity: slot.label,
        start: clock(slot.start),
        end: clock(slot.end),
        travelMinutes: slot.travelMinutes,
        stay: slot.end - slot.start,
        travel:
          slot.travelMinutes > 0
            ? (transport === 'car' ? '차량' : '도보') + ' 약 ' + slot.travelMinutes + '분'
            : '',
      }
    })
    if (ordered.length !== places.length || ordered.some((id, i) => id !== places[i].id))
      throw invalid()
    return {
      date: day.date,
      centerName: day.centerName,
      radiusKm: day.radiusKm,
      places,
      items,
      start: items[0]?.start ?? clock(start),
      finish: items.at(-1)?.end ?? clock(start),
      note: day.note,
      late: lastEnd > 21 * 60,
    }
  })
}

// Only infer windows from explicit daily ranges, never from arbitrary numbers in notices.
function visitWindows(details, date) {
  const hours = String(details?.hours || '').trim()
  const rest = String(details?.restDate || '').trim()
  const weekday = '일월화수목금토'[new Date(date).getUTCDay()]
  const closed = rest.match(/^(?:매주\s*)?([일월화수목금토])요일(?:\s*(?:휴무|휴관|정기휴일))?$/)
  if (closed?.[1] === weekday || /^(휴무|휴관|정기휴무)$/.test(hours)) return { closed: true }
  let uncertain = !!rest && !closed && !/^(연중무휴|없음|무휴)$/.test(rest)
  if (/^(?:매일\s*)?24시간(?:\s*영업)?$/.test(hours)) return { ranges: [[0, 1440]], uncertain }
  const ranges = []
  const pattern = /(\d{1,2}):([0-5]\d)\s*(?:[~～–—-]|부터)\s*(\d{1,2}):([0-5]\d)/g
  let pause
  for (const raw of hours
    .replace(/(?:라스트\s*오더|주문\s*마감|last\s*order)\s*:?\s*\d{1,2}:\d{2}/gi, () => {
      uncertain = true
      return ''
    })
    .replace(/(평일|주말|월~금|토~일)/g, ',$1')
    .replace(/(\d{1,2})시\s*(?:([0-5]\d)분)?/g, (_, h, m) => h + ':' + (m || '00'))
    .replace(/(브레이크\s*타임|휴게시간|준비시간|break\s*time)/gi, ',$1')
    .split(/[\n,;/]+/)) {
    const group = raw.match(/^\s*(평일|주말|월~금|토~일)/)?.[1]
    if (group && ['주말', '토~일'].includes(group) !== ['토', '일'].includes(weekday)) continue
    const line = group ? raw.replace(group, '') : raw
    if (group && /^\s*(휴무|휴관)\s*$/.test(line)) return { closed: true }
    const other = line
      .replace(pattern, '')
      .replace(/매일|영업시간|운영시간|이용시간|연중무휴|[\s:()·]/g, '')
    const br = /^(브레이크타임|휴게시간|준비시간|breaktime)$/i.test(other)
    if (other && !br) return { uncertain: true }
    for (const m of line.matchAll(pattern)) {
      const start = Number(m[1]) * 60 + Number(m[2]),
        end = Number(m[3]) * 60 + Number(m[4])
      if (start >= 1440 || end > 1440 || start === end) return { uncertain: true }
      if (br) pause = [start, end]
      else if (end < start) ranges.push([0, end], [start, 1440])
      else ranges.push([start, end])
    }
  }
  if (!ranges.length) return { uncertain: true }
  let available = ranges
  if (pause)
    available = ranges
      .flatMap(([a, b]) => [
        [a, Math.min(b, pause[0])],
        [Math.max(a, pause[1]), b],
      ])
      .filter(([a, b]) => a < b)
  return { ranges: available.sort((a, b) => a[0] - b[0]), uncertain }
}

export function checkDay(day, detailsById, endTime) {
  const items = [],
    excluded = []
  let lastEnd = 0,
    travel = 0
  const limit = timeMinutes(endTime)
  for (const item of day.items) {
    const place = item.place
    const details = detailsById.get(place.id)
    const period = eventPeriodStatus(details, null, day.date)
    const hours = visitWindows(details, day.date)
    travel += item.travelMinutes
    const earliest = Math.max(timeMinutes(item.start), lastEnd + travel)
    const start = hours.ranges
      ? hours.ranges
          .map(([a, b]) => (Math.max(a, earliest) + item.stay <= b ? Math.max(a, earliest) : null))
          .find((t) => t !== null)
      : earliest
    const reason =
      period.state === 'warning'
        ? '행사 기간 외'
        : hours.closed
          ? '휴무일'
          : start == null
            ? '영업시간 외'
            : start + item.stay > limit
              ? '일정 종료 시간 초과'
              : ''
    if (reason) {
      excluded.push(place.name + ' · ' + reason)
      continue
    }
    lastEnd = start + item.stay
    const check = hours.uncertain ? '방문 전 영업시간을 확인해 주세요.' : ''
    const info = [
      details?.hours,
      details?.restDate && '휴무 정보 ' + details.restDate,
      !isEvent(place) && period.period,
      check,
    ]
      .filter(Boolean)
      .join(' · ')
    items.push({
      ...item,
      start: clock(start),
      end: clock(lastEnd),
      availability: info,
      check,
      adjusted: start !== timeMinutes(item.start),
      travel: items.length
        ? travel === item.travelMinutes
          ? item.travel
          : '이동 여유 ' + travel + '분'
        : '',
    })
    travel = 0
  }
  const places = items.map((i) => i.place)
  return {
    ...day,
    items,
    places,
    start: items[0]?.start ?? day.start,
    finish: items.at(-1)?.end,
    late: lastEnd > 1260,
    note: [day.note, excluded.length ? '추천 제외 · ' + excluded.join(' / ') : '']
      .filter(Boolean)
      .join(' '),
  }
}
