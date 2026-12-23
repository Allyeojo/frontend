import assert from 'node:assert/strict'
import { createServer } from 'vite'
import { chromium } from 'playwright-core'
process.env.VITE_API_BASE_URL = '/api'
if (!process.env.LIVE_MAP) process.env.VITE_GOOGLE_MAPS_API_KEY = ''
const server = await createServer({ server: { host: '127.0.0.1', port: 0 } })
await server.listen()
const browser = await chromium.launch({ channel: 'chrome', headless: true })
try {
  const page = await browser.newPage({ viewport: { width: 1366, height: 900 } })
  page.setDefaultTimeout(5000)
  const errors = []
  page.on('pageerror', (e) => {
    errors.push(e.message)
    console.log(e.message)
  })
  const origin = server.resolvedUrls.local[0]
  const places = [
    '동궁과 월지',
    '불국사',
    '국립경주박물관',
    '첨성대',
    '월정교',
    '대릉원',
    '황리단길',
    '보문호',
    '경주타워',
    '교촌한옥마을',
  ].map((name, i) => ({
    id: 'p' + i,
    name,
    category: '관광지',
    reason: '경북 경주시',
    region: 'gyeongju',
    lat: 35.82 + (i % 3) * 0.011,
    lng: 129.2 + Math.floor(i / 3) * 0.025,
    minutes: 60,
    image: i ? '' : 'https://test.invalid/donggung.jpg',
  }))
  const room = {
    supportsBatchProposals: true,
    id: 'demo',
    name: '우리의 경주 여행',
    region: 'gyeongju',
    invite: 'demo',
    host: 'me',
    hostId: '1',
    userId: '1',
    dates: { startDate: '2027-04-09', endDate: '2027-04-11' },
    confirmedIds: [],
    places,
    participants: Array.from({ length: 8 }, (_, i) => ({
      userId: String(i + 1),
      name: ['수연', '지우', '가은', '현우', '지민', '선우', '민지', '나연'][i],
      placeIds: i === 7 ? [] : i ? ['p0'] : ['p0', 'p2'],
    })),
    candidates: places.slice(0, 8).map((p, i) => ({
      placeId: p.id,
      votes: [7, 6, 5, 4, 3, 3, 2, 1][i],
      reason: '첫날 저녁에 야경 보면서 산책하면 어때요?',
      proposer: '2',
    })),
  }
  await page.route('**/*', async (route) => {
    const r = route.request(),
      u = new URL(r.url())
    if (u.hostname === 'test.invalid') return route.fulfill({ path: 'public/images/donggung.jpg' })
    if (u.origin !== new URL(origin).origin)
      return process.env.LIVE_MAP &&
        ['maps.googleapis.com', 'maps.gstatic.com', 'maps.google.com'].includes(u.hostname)
        ? route.continue()
        : route.abort()
    if (!u.pathname.startsWith('/api/')) return route.continue()
    let data = room
    if (u.pathname === '/api/members/me') data = { id: '1', name: '수연' }
    if (u.pathname === '/api/tourism/places')
      data = {
        places:
          u.searchParams.get('category') === '음식점'
            ? []
            : u.searchParams.get('category')
              ? [places[9]]
              : [places[8], places[9]],
        total: 2,
        hasNext: false,
      }
    if (u.pathname.endsWith('/vote')) {
      const adding = r.method() === 'PUT'
      const id = adding ? r.postDataJSON().placeId : u.searchParams.get('placeId')
      const me = room.participants[0]
      me.placeIds = adding ? [...me.placeIds, id] : me.placeIds.filter((pid) => pid !== id)
      room.candidates.find((c) => c.placeId === id).votes += adding ? 1 : -1
    }
    if (u.pathname.endsWith('/candidates')) {
      const body = r.postDataJSON()
      assert.deepEqual(body, { placeIds: ['p8', 'p9'] })
      for (const placeId of body.placeIds)
        room.candidates.push({ placeId, votes: 0, proposer: '1' })
      data = { addedCount: 2 }
    }
    if (u.pathname.endsWith('/plan')) data = { plan: null }
    if (u.pathname.endsWith('/route'))
      data = {
        ids: room.confirmedIds,
        timetable: room.confirmedIds.map((placeId, i) => ({
          placeId,
          arrival: '1' + i + ':00',
          departure: '1' + i + ':50',
          travelMinutes: 10,
          stayMinutes: 50,
        })),
        finalTravelMinutes: 0,
        finish: '12:50',
        overMinutes: 0,
      }
    if (u.pathname.endsWith('/messages')) data = []
    return route.fulfill({ json: data })
  })
  await page.goto(origin + 'trips/demo')
  await page.locator('.poll-list article').first().waitFor()
  if (process.env.LIVE_MAP) await page.locator('.gm-style').waitFor()
  else await page.locator('.candidate-pin.active').waitFor()
  if (process.env.LIVE_MAP)
    await page.locator('.gm-style [title^=동궁]').first().waitFor({ state: 'attached' })
  if (process.env.SHOT) {
    if (process.env.LIVE_MAP)
      await page.locator('.gm-style [title^=동궁]:visible').first().waitFor({ timeout: 20000 })
    if (process.env.LIVE_MAP)
      await page
        .locator('.gm-style')
        .getByText(/지도 데이터/)
        .filter({ visible: true })
        .first()
        .waitFor({ timeout: 18000 })
    await page.screenshot({ path: '../board-test.png', fullPage: true })
  }
  await page.locator('.manage summary').click()
  await page.locator('.management .danger').click()
  await page.getByText('여행방 삭제 확인').waitFor()
  await page.keyboard.press('Escape')
  await page.locator('dialog[open]').waitFor({ state: 'hidden' })
  await page.locator('article .fields').nth(1).click()
  assert.equal(await page.innerText('.candidate-detail h3'), '불국사')
  if (!process.env.LIVE_MAP) {
    await page.getByText('이곳 확대').click()
    await page.waitForFunction(() => document.querySelectorAll('.candidate-pin').length === 1)
    await page.getByText('전체 후보 보기').click()
    await page.waitForFunction(() => document.querySelectorAll('.candidate-pin').length === 8)
    assert.equal(await page.locator('.candidate-pin.active').getAttribute('title'), '불국사')
    await page.locator('.candidate-pin[title="월정교"]').click()
    assert.equal(await page.innerText('.candidate-detail h3'), '월정교')
  }
  await page.locator('article .ballot').nth(1).click()
  await page.getByText('2곳 동률').waitFor()
  await page.locator('.filters button').filter({ hasText: '내 선택' }).first().click()
  await page.waitForFunction(() => document.querySelectorAll('.poll-list article').length === 3)
  await page.locator('.suggest').click()
  const dialog = page.locator('dialog[open]')
  const before = await dialog.boundingBox()
  await page.locator('.proposal li button').first().click()
  await page.locator('.proposal .filters button').nth(2).click()
  await page.getByText('검색 결과가 없습니다.', { exact: false }).waitFor()
  assert.deepEqual(await dialog.boundingBox(), before)
  await page.locator('.proposal .filters button').nth(1).click()
  await page.locator('.proposal li button').filter({ hasText: '교촌한옥마을' }).click()
  await page.getByLabel('교촌한옥마을 선택 해제').click()
  assert.equal(await dialog.locator('.selection button').count(), 1)
  await page.locator('.proposal li button').filter({ hasText: '교촌한옥마을' }).click()
  assert.deepEqual(await dialog.boundingBox(), before)
  assert.equal(await dialog.locator('.selection button').count(), 2)
  assert.equal(await page.getByLabel('제안 이유').count(), 0)
  if (process.env.SHOT) await dialog.screenshot({ path: '../modal-test.png' })
  await page.locator('.submit-place button').click()
  await page.locator('.candidate-detail h3').filter({ hasText: '경주타워' }).waitFor()
  await page.waitForFunction(() => document.querySelectorAll('.poll-list article').length === 10)
  await page.setViewportSize({ width: 360, height: 800 })
  await page.locator('article .fields').first().click()
  await page.locator('dialog[open] .candidate-detail').waitFor()
  assert.ok(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth))
  await page.keyboard.press('Escape')
  await page.locator('dialog[open]').waitFor({ state: 'hidden' })
  await page.locator('.suggest').click()
  const size = await dialog.boundingBox()
  await page.locator('.proposal .filters button').last().click()
  await page.locator('.proposal li button').first().waitFor()
  assert.deepEqual(await dialog.boundingBox(), size)
  assert.equal(await dialog.evaluate((el) => el.scrollWidth <= el.clientWidth), true)
  room.participants = room.participants.slice(0, 1)
  for (const c of room.candidates)
    c.votes = Number(room.participants[0].placeIds.includes(c.placeId))
  await page.reload()
  await page.locator('.poll-list article').first().waitFor()
  assert.equal(await page.locator('.support,.turnout,.tie,.step-actions').count(), 0)
  assert.ok(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth))
  room.confirmedIds = ['p0', 'p1', 'p2']
  await page.reload()
  await page.locator('.schedule .station').first().waitFor()
  for (const width of [360, 1366]) {
    await page.setViewportSize({ width, height: 900 })
    const tabs = page.locator('.tabs button')
    for (const i of [0, 1, 2]) {
      await tabs.nth(i).click()
      await page.locator('#room-stage-' + i + ' .stage-grid').waitFor()
      assert.equal(
        await page.locator('#room-stage-' + i + ' .stage-card').count(),
        width === 360 && i === 0 ? 1 : 2,
      )
      assert.ok(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth))
      assert.equal(await page.locator('#room-chat').isVisible(), false)
      if (process.env.STAGES && i && width === 1366)
        await page.screenshot({ path: '../stage-' + i + '.png', fullPage: true })
    }
  }
  assert.deepEqual(errors, [])
  console.log('Vote board passed')
} finally {
  await browser.close()
  await server.close()
}
