import { meters } from '../../stores/exploreTray.js'
import { checkDay, buildRecommendedDays, tripDays, validTravelHours } from './aiItinerary'
import { travelApi } from '@/services/travelApi'
import { mapAttractions } from '@/services/attractionAdapter'

// A curated selection, not a real-time popularity ranking.
const highlights = [
  ['seoul', '경복궁'],
  ['busan', '해운대해수욕장'],
  ['jeju', '성산일출봉'],
  ['gangwon', '경포해변'],
  ['gyeongju', '불국사'],
  ['jeonbuk', '전주한옥마을'],
  ['seoul', '남산서울타워'],
  ['incheon', '송도 센트럴파크'],
  ['jeonnam', '여수 해상케이블카'],
  ['busan', '광안리해수욕장'],
  ['jeju', '협재해수욕장'],
  ['gyeonggi', '수원화성'],
]

const cache = new Map()
const normalize = (text) => text.replace(/\s/g, '')
async function findSpot([region, keyword], signal) {
  if (cache.has(keyword)) return cache.get(keyword)
  const result = await travelApi.searchPlaces(region, null, 1, signal, { keyword, sort: 'photo' })
  const matches = result.places.filter((place) =>
    normalize(place.name).includes(normalize(keyword)),
  )
  const place =
    matches.find((p) => normalize(p.name) === normalize(keyword)) ||
    matches.find((p) => p.category === '관광지') ||
    matches[0]
  const match = { place, cached: result.cached }
  if (place && !result.cached) cache.set(keyword, match)
  return match
}
export async function popularPlaces(
  page,
  signal,
  region = 'busan',
  anchor,
  scheduled = new Set(),
  previousRadius = 0,
) {
  // Keep pagination on the same radius until the first stop changes.
  if (anchor) {
    const radii = page === 1 ? [2000, 5000] : previousRadius ? [previousRadius] : []
    for (const radius of radii) {
      const data = await travelApi.searchPlaces(region, '관광지', page, signal, {
        lat: anchor.lat,
        lng: anchor.lng,
        radius,
      })
      signal.throwIfAborted()
      const rows = data.places.filter(
        (p) => p.region === region && p.id !== anchor.id && meters(anchor, p) <= radius,
      )
      if (page > 1 || rows.some((p) => !scheduled.has(p.id))) {
        return {
          places: mapAttractions(rows),
          radius,
          totalCount: data.total,
          hasNext: data.hasNext,
          cached: data.cached,
        }
      }
    }
  }
  const featured = page === 1 ? highlights.filter(([id]) => id === region) : []
  const [data, matches] = await Promise.all([
    travelApi.searchPlaces(region, '관광지', page, signal, { sort: 'photo' }),
    Promise.allSettled(featured.map((entry) => findSpot(entry, signal))),
  ])
  signal.throwIfAborted()
  let rows = [...matches.map((r) => r.value?.place), ...data.places].filter(
    (p) => p?.region === region && p.category === '관광지',
  )

  let cached = data.cached
  if (page === 1 && !data.hasNext && !rows.some((p) => !scheduled.has(p.id))) {
    const catalog = await travelApi.request(
      '/catalog?' + new URLSearchParams({ region, category: '관광지' }),
      'GET',
      undefined,
      signal,
    )
    const available = catalog.places.filter(
      (p) => p.region === region && p.category === '관광지' && !scheduled.has(p.id),
    )
    if (anchor) available.sort((a, b) => meters(anchor, a) - meters(anchor, b))
    rows = available.slice(0, 20)
    cached = true
  }
  return {
    places: mapAttractions(rows),
    totalCount: rows.length,
    hasNext: data.hasNext,
    cached,
    someCached: matches.some((r) => r.value?.place && r.value.cached),
  }
}
export async function aiPlaces(region, preference, signal, options) {
  const { startDate, endDate, density, transport, startTime, endTime } = options
  const days = tripDays(startDate, endDate)
  if (days < 1 || days > 14) throw new Error('여행 기간은 1~14일로 설정해 주세요.')
  if (!validTravelHours(startTime, endTime)) throw new Error('일정 시작·종료 시간을 확인해 주세요.')
  const result = await travelApi.generateCourse(
    {
      region,
      startDate,
      days,
      preference: (preference || '대표 관광 명소').slice(0, 600),
      density,
      transport,
      startTime,
      endTime,
    },
    signal,
  )
  signal.throwIfAborted()
  const proposed = buildRecommendedDays(result, region, startDate, days, transport, {
    startTime,
    endTime,
  })
  const queue = proposed.flatMap((day) => day.places)
  const details = new Map()
  const lookupSignal = AbortSignal.any([signal, AbortSignal.timeout(12000)])
  async function worker() {
    while (queue.length) {
      signal.throwIfAborted()
      const { id } = queue.shift()
      try {
        const data = await travelApi.request(
          '/tourism/details/' + encodeURIComponent(id),
          'GET',
          undefined,
          AbortSignal.any([lookupSignal, AbortSignal.timeout(5000)]),
        )
        details.set(id, data ?? null)
      } catch {
        signal.throwIfAborted()
        details.set(id, null)
      }
    }
  }
  await Promise.all(Array.from({ length: Math.min(4, queue.length) }, worker))
  signal.throwIfAborted()
  const itinerary = proposed.map((day) => checkDay(day, details, endTime))
  const places = itinerary.flatMap((day) => day.places)
  return {
    places,
    days: itinerary,
    details,
    totalCount: places.length,
    hasNext: false,
    explanation: [result.explanation, result.notice].filter(Boolean).join(' '),
    basic: result.mode !== 'ai',
  }
}
