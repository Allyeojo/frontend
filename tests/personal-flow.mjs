import assert from 'node:assert/strict'
import { createServer } from 'vite'
import { chromium } from 'playwright-core'
process.env.VITE_API_BASE_URL = '/api'
if (!process.env.LIVE_MAP) process.env.VITE_GOOGLE_MAPS_API_KEY = ''
const server = await createServer({ server: { host: '127.0.0.1', port: 0 } })
await server.listen()
const origin = server.resolvedUrls.local[0]
const browser = await chromium.launch({ channel: 'chrome' })
try {
  const p = await browser.newPage({ viewport: { width: 1366, height: 900 } })
  const errors = []
  p.on('pageerror', (e) => errors.push(e.message))
  p.setDefaultTimeout(5000)
  const date = (i) => new Date(Date.now() + i * 86400000).toISOString().slice(0, 10)
  const places = ['동궁과 월지', '불국사', '국립경주박물관'].map((name, i) => ({
    name,
    id: 'p' + i,
    category: '관광지',
    region: 'gyeongju',
    reason: '경북 경주시',
    lat: [35.8346, 35.7901, 35.8291][i],
    lng: [129.2265, 129.3321, 129.2288][i],
    minutes: 60,
    image: 'https://test.invalid/' + ['donggung', 'bulguksa', 'museum'][i] + '.jpg',
  }))
  let plans = ['경주에서 보내는 주말', '가을 산책', '지난 나들이'].map((name, i) => ({
    id: String(i),
    name,
    region: 'gyeongju',
    start: '09:00',
    end: '19:00',
    ids: [...places.slice(i), ...places.slice(0, i)].map((p) => p.id),
    startDate: i === 1 ? null : date(8 - i * 12),
    endDate: i === 1 ? null : date(9 - i * 12),
    notes: { p0: '산책로를 따라 천천히 걷기' },
    visitDates: i === 1 ? {} : { p2: date(9 - i * 12) },
    stays: {},
    timetable: places.map((v, j) => ({
      placeId: v.id,
      arrival: j ? '10:30' : '09:00',
      departure: j ? '11:30' : '10:00',
      stay: 60,
      travelMinutes: j === 1 ? 30 : 0,
    })),
  }))
  await p.route('**/*', (r) => {
    const req = r.request(),
      url = new URL(req.url()),
      path = url.pathname
    if (url.hostname === 'test.invalid') return r.fulfill({ path: 'public/images' + path })
    if (
      process.env.LIVE_MAP &&
      ['maps.googleapis.com', 'maps.gstatic.com', 'maps.google.com'].includes(url.hostname)
    )
      return r.continue()
    if (url.origin !== new URL(origin).origin) return r.abort()
    if (!path.startsWith('/api/')) return r.continue()
    let data = {}
    if (path === '/api/members/me') data = { id: 'me', name: '수연' }
    else if (path === '/api/plans' && req.method() === 'POST') {
      data = { ...req.postDataJSON(), id: 'copy' }
      plans.push(data)
    } else if (path === '/api/plans/copy' && req.method() === 'DELETE') {
      plans = plans.filter((t) => t.id !== 'copy')
    } else if (path === '/api/plans') data = plans
    else if (path === '/api/rooms' || path.endsWith('districts')) data = []
    else data = { places, total: 3, hasNext: false }
    return r.fulfill({ json: data })
  })
  const btn = (name) => p.getByRole('button', { name, exact: true })
  const fit = async () =>
    assert.ok(await p.evaluate(() => document.documentElement.scrollWidth <= innerWidth))
  await p.goto(origin + 'my-trips')
  await p.locator('.featured').waitFor()
  for (const width of [320, 1025, 1366]) {
    await p.setViewportSize({ width, height: 900 })
    await fit()
  }
  if (process.env.SHOT) await p.screenshot({ path: '../personal-list.png' })
  await btn('날짜 미정').click()
  assert.equal(await p.locator('.cards article').count(), 1)
  await btn('전체 일정').click()
  await p.getByLabel('일정 검색').fill('주말')
  assert.equal(await p.locator('.cards article').count(), 1)
  await p.locator('.card-link').first().click()
  await p.locator('.memo').waitFor()
  if (process.env.LIVE_MAP)
    await p
      .locator('.gm-style')
      .getByText(/지도 데이터/)
      .filter({ visible: true })
      .first()
      .waitFor({ timeout: 18000 })
  if (process.env.SHOT)
    await p.screenshot({ path: '../personal-detail.png', animations: 'disabled', fullPage: true })
  await p.locator('.stop').nth(1).click()
  assert.equal(await p.locator('.place-info h3').innerText(), '불국사')
  await p.setViewportSize({ width: 360, height: 820 })
  await fit()
  await p.locator('.tabs button').nth(1).click()
  await p.getByText('국립경주박물관', { exact: true }).first().waitFor()
  await btn('여행담에 제안하기').click()
  await p.locator('dialog[open]').waitFor()
  await p.keyboard.press('Escape')
  await btn('일정 복제').click()
  await btn('복제하기').click()
  await p.waitForURL('**/my-trips/copy')
  await btn('일정 삭제').click()
  await btn('취소').click()
  assert.equal(plans.length, 4)
  await btn('일정 삭제').click()
  await btn('삭제 확인').click()
  await p.locator('.featured').waitFor()
  assert.equal(plans.length, 3)
  await p.locator('.featured').click()
  await p.locator('.tabs button').nth(1).click()
  await p.getByText('일정 수정', { exact: true }).click()
  await p.locator('.editing-plan').waitFor()
  await p.locator('.stop').filter({ hasText: '국립경주박물관' }).waitFor()
  assert.deepEqual(errors, [])
  console.log('Personal trips passed')
} finally {
  await browser.close()
  await server.close()
}
