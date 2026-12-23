import assert from 'node:assert/strict'
import { createServer } from 'vite'
import { chromium } from 'playwright-core'

process.env.VITE_API_BASE_URL = '/api'
process.env.VITE_GOOGLE_MAPS_API_KEY = ''
const server = await createServer({ server: { port: 0, host: '127.0.0.1' } })
await server.listen()
const origin = server.resolvedUrls.local[0]
const browser = await chromium.launch({ channel: 'chrome', headless: true })
const point = (id, name, category = '관광지') => ({
  id,
  name,
  category,
  region: 'busan',
  reason: '부산광역시',
  image: '',
  lat: 35.1,
  lng: 129.1,
  minutes: 60,
})
const festival = point('tour-busan-123', '겨울 축제', '공연')
const expired = point('tour-busan-124', '가을 축제', '공연')
const rows = [
  festival,
  expired,
  ...Array.from({ length: 18 }, (_, i) => point('p' + i, '관광지 ' + i)),
]

try {
  const page = await browser.newPage({ viewport: { width: 1280, height: 850 } })
  page.setDefaultTimeout(8000)
  const errors = []
  page.on('pageerror', (error) => errors.push(error.message))
  await page.addInitScript(
    ({ point }) => {
      sessionStorage.setItem(
        'haru.exploreTray',
        JSON.stringify({
          index: 0,
          region: 'busan',
          days: [
            { date: '', places: [point], notes: {}, stays: {} },
            { date: '', places: [], notes: {}, stays: {} },
          ],
        }),
      )
    },
    { point: point('scheduled', '기존 일정') },
  )
  await page.route('**/*', async (route) => {
    const url = new URL(route.request().url())
    if (url.origin !== new URL(origin).origin) return route.fulfill({ status: 204 })
    if (!url.pathname.startsWith('/api/')) return route.continue()
    let data = null
    if (url.pathname === '/api/rooms/fixture')
      data = { dates: { startDate: '2026-12-28', endDate: '2026-12-29' } }
    else if (url.pathname === '/api/tourism/districts') data = []
    else if (url.pathname === '/api/tourism/places') {
      const keyword = url.searchParams.get('keyword')
      const places = url.searchParams.has('radius')
        ? rows.slice(2)
        : keyword === '겨울 축제'
          ? [festival]
          : rows
      data = { places, total: places.length, hasNext: false }
    } else if (url.pathname.startsWith('/api/tourism/details/')) {
      data = url.pathname.endsWith('123')
        ? {
            eventStartDate: '2026-12-29',
            eventEndDate: '2026-12-29',
            hours: '18:00',
            venue: '광장',
            fee: '무료',
          }
        : { eventStartDate: '2026-10-01', eventEndDate: '2026-10-02' }
    } else if (url.pathname.startsWith('/api/weather/')) data = { available: false }
    else if (url.pathname.startsWith('/api/tourism/hours/')) data = { hours: '09:00' }
    return route.fulfill({ json: data })
  })
  await page.goto(new URL('/explore?region=6&tripId=fixture', origin).href)
  await page.getByText('검색 결과 20곳', { exact: true }).waitFor()
  await page
    .locator('.event-period.warning')
    .filter({ hasText: '여행 기간과 맞지 않는 행사' })
    .waitFor()
  await page
    .locator('.event-period.warning')
    .filter({ hasText: '선택한 Day에는 진행되지 않는 행사' })
    .waitFor()
  const day = page.getByRole('button', { name: 'Day 1', exact: true })
  const back = page.getByRole('button', { name: '← 내 일정으로 돌아가기' })
  const panel = page.locator('.results-panel')
  assert.equal(await day.isVisible(), false)
  await panel.evaluate((el) => {
    el.scrollTop = el.scrollHeight
  })
  assert.ok(await panel.evaluate((el) => el.scrollTop > 200))
  await back.click()
  await page.locator('.itinerary .place').filter({ hasText: '기존 일정' }).waitFor()
  await page.waitForFunction(() => document.querySelectorAll('.list article').length === 4)
  await page.getByText('기존 일정 주변 관광지', { exact: true }).waitFor()
  assert.equal(await page.locator('.load-more').count(), 0)
  await page.getByRole('button', { name: 'Day 2', exact: true }).click()
  await page
    .getByRole('button', { name: 'Day 2', pressed: true })
    .and(page.getByTitle('2026-12-29'))
    .waitFor()
  assert.equal(
    await page
      .locator('.event-period.warning')
      .filter({ hasText: '선택한 Day에는 진행되지 않는 행사' })
      .count(),
    0,
  )

  await page.getByRole('searchbox', { name: '키워드' }).fill('겨울 축제')
  await page.getByRole('button', { name: '검색', exact: true }).click()
  await page.getByText('“겨울 축제” · 검색 결과 1곳', { exact: true }).waitFor()
  assert.equal(await page.locator('.detail').count(), 0, 'Single search result must not auto-open')
  await page.locator('.result').filter({ hasText: '겨울 축제' }).click()
  await page.getByRole('heading', { name: '겨울 축제', exact: true }).waitFor()
  await page.getByText('광장', { exact: false }).waitFor()
  await page.getByRole('button', { name: '← 검색 결과' }).click()
  await page.getByText('“겨울 축제” · 검색 결과 1곳', { exact: true }).waitFor()
  await page.setViewportSize({ width: 390, height: 844 })
  await page.getByRole('searchbox', { name: '키워드' }).fill('축제')
  await page.getByRole('button', { name: '검색', exact: true }).click()
  await page.getByText('“축제” · 검색 결과 20곳', { exact: true }).waitFor()
  assert.equal(await day.isVisible(), false)
  assert.ok(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth))
  await page.goBack()
  await day.waitFor()
  assert.equal(
    await page.getByRole('button', { name: 'Day 2', exact: true }).getAttribute('aria-pressed'),
    'true',
  )
  await page.goto(new URL('/explore?region=6&keyword=겨울%20축제', origin).href)
  await page.getByText('여행 날짜 미정 · 일정 확인 필요', { exact: true }).waitFor()
  await page.getByLabel('탐색 출발일', { exact: true }).fill('2026-12-28')
  await page
    .locator('.event-period.warning')
    .filter({ hasText: '선택한 Day에는 진행되지 않는 행사' })
    .waitFor()
  await back.click()
  await page.getByRole('button', { name: 'Day 2', exact: true }).click()
  await page.getByRole('searchbox', { name: '키워드' }).fill('겨울 축제')
  await page.getByRole('button', { name: '검색', exact: true }).click()
  await page.getByText('“겨울 축제” · 검색 결과 1곳', { exact: true }).waitFor()
  assert.equal(await page.locator('.event-period.warning').count(), 0)
  assert.deepEqual(errors, [])
  console.log(
    'Explore: search-only panel, four suggestions, mobile back navigation, room period warnings, selected Day updates, search list and detail navigation passed.',
  )
} finally {
  await browser.close()
  await server.close()
}
