import assert from 'node:assert/strict'
import { createServer } from 'vite'
import { chromium } from 'playwright-core'

process.env.VITE_API_BASE_URL = '/api'
process.env.VITE_GOOGLE_MAPS_API_KEY = ''
const server = await createServer({ server: { port: 0, host: '127.0.0.1' } })
await server.listen()
const origin = server.resolvedUrls.local[0]
const browser = await chromium.launch({ channel: 'chrome', headless: true })
const rows = Array.from({ length: 18 }, (_, i) => ({
  id: 'p' + i,
  name: '추천 장소 ' + (i + 1),
  region: 'busan',
  category: i % 6 === 2 ? '음식점' : '관광지',
  lat: 35.1 + i * 0.0002,
  lng: 129.1,
  reason: '부산광역시',
  minutes: 60,
  image: '',
}))
try {
  const page = await browser.newPage({ viewport: { width: 1280, height: 850 } })
  page.setDefaultTimeout(8000)
  const errors = []
  page.on('pageerror', (error) => errors.push(error.message))
  let request
  await page.route('**/*', async (route) => {
    const url = new URL(route.request().url())
    if (url.origin !== new URL(origin).origin) return route.fulfill({ status: 204 })
    if (!url.pathname.startsWith('/api/')) return route.continue()
    let data = null
    if (url.pathname === '/api/tourism/districts') data = []
    else if (url.pathname === '/api/tourism/places')
      data = { places: rows, total: rows.length, hasNext: false }
    else if (url.pathname === '/api/recommendations/course') {
      request = route.request().postDataJSON()
      data = {
        mode: 'ai',
        explanation: '가까운 관광지와 식당을 묶었어요.',
        days: Array.from({ length: request.days }, (_, i) => {
          const offsets = [0, 8, 13, 18]
          const places = rows.slice(offsets[i], offsets[i + 1])
          return {
            date: new Date(Date.parse(request.startDate) + i * 86400000).toISOString().slice(0, 10),
            places,
            centerId: places[0].id,
            centerName: places[0].name,
            centerLat: places[0].lat,
            centerLng: places[0].lng,
            radiusKm: 1.5,
            timeline: places.map((p, j) => ({
              placeId: p.id,
              label: '방문',
              start: 540 + j * 50,
              end: 585 + j * 50,
              travelMinutes: j ? 5 : 0,
            })),
          }
        }),
      }
    } else if (url.pathname.startsWith('/api/weather/')) data = { available: false }
    else if (url.pathname.startsWith('/api/tourism/details/'))
      data = url.pathname.endsWith('/p0') ? { hours: '10:00~20:00' } : {}
    else if (url.pathname.startsWith('/api/tourism/hours/')) data = { hours: '09:00' }
    return route.fulfill({ json: data })
  })
  await page.goto(new URL('/explore?region=6', origin).href)
  await page.locator('.ai-pick').click()
  const modal = page.getByRole('dialog', { name: 'AI 관광지 추천' })
  await modal.getByLabel('출발일', { exact: true }).fill('2026-12-30')
  await modal.getByLabel('종료일', { exact: true }).fill('2027-01-01')
  await modal.getByLabel('일정 시작 시간').fill('09:00')
  await modal.getByLabel('일정 종료 시간').fill('17:00')
  await modal.getByRole('button', { name: '빼곡하게' }).click()
  await modal.getByRole('button', { name: '3일 추천 코스 만들기' }).click()
  await page.getByText('3일 · 총 18곳 추천', { exact: true }).waitFor()
  assert.equal(request.days, 3)
  assert.equal(request.density, '빼곡하게')
  assert.equal(request.stopsPerDay, undefined)
  assert.equal(request.startDate, '2026-12-30')
  assert.equal(request.startTime, '09:00')
  assert.equal(request.endTime, '17:00')
  assert.equal(await page.locator('.ai-timeline article').count(), 8)
  assert.match(await page.locator('.ai-time').first().innerText(), /10:00 – 10:45/)
  assert.match(await page.locator('.ai-availability').nth(1).innerText(), /영업시간을 확인/)
  const tabs = page.getByRole('group', { name: '추천 일차 선택' })
  await tabs.getByRole('button', { name: /Day 2/ }).click()
  await page.getByRole('heading', { name: 'Day 2 · 2026-12-31' }).waitFor()
  assert.equal(await page.locator('.ai-timeline article').count(), 5)
  await page.locator('.ai-timeline article').first().locator('.result').click()
  await page.getByRole('heading', { name: '추천 장소 9', exact: true }).waitFor()
  await page.getByRole('button', { name: '← 추천 코스' }).click()
  await page.getByRole('heading', { name: 'Day 2 · 2026-12-31' }).waitFor()
  await page.setViewportSize({ width: 390, height: 844 })
  await tabs.getByRole('button', { name: /Day 3/ }).click()
  await page.getByRole('heading', { name: 'Day 3 · 2027-01-01' }).waitFor()
  assert.ok(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth))
  await page.getByRole('button', { name: '전체 코스를 내 일정에 적용' }).click()
  await page.getByRole('group', { name: '일차 선택' }).waitFor()
  const saved = await page.evaluate(() => JSON.parse(sessionStorage.getItem('haru.exploreTray')))
  assert.deepEqual(
    saved.days.map((day) => day.places.length),
    [8, 5, 5],
  )
  assert.deepEqual(
    saved.days.map((day) => day.date),
    ['2026-12-30', '2026-12-31', '2027-01-01'],
  )
  assert.equal(saved.days[0].start, '10:00')
  assert.deepEqual(errors, [])
  console.log(
    'AI explore: dates, 18 places, daily tabs, detail, mobile and applying all days passed.',
  )
} finally {
  await browser.close()
  await server.close()
}
