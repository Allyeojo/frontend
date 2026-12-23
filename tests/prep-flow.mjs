import assert from 'node:assert/strict'
import { createServer } from 'vite'
import { chromium } from 'playwright-core'
process.env.VITE_API_BASE_URL = '/api'
process.env.VITE_GOOGLE_MAPS_API_KEY = ''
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
    '해운대옛날팥빙수단팥죽',
    '첨성대',
  ].map((name, i) => ({
    id: 'p' + i,
    name,
    category: i === 3 ? '음식점' : '관광지',
    address: '예시로 ' + (i + 1) + '길',
    region: 'gyeongju',
    image: i < 3 ? '/images/' + ['donggung', 'bulguksa', 'museum'][i] + '.jpg' : '',
  }))
  const dates = { startDate: '2027-04-09', endDate: '2027-04-11' }
  const room = {
    id: 'demo',
    name: '우리의 경주 여행',
    invite: 'demo',
    region: 'gyeongju',
    host: 'me',
    userId: '1',
    hostId: '1',
    participants: [{ userId: '1', name: '수연', placeIds: [] }],
    dates,
    confirmedIds: places.map((p) => p.id),
    places,
    candidates: places.map((p) => ({ placeId: p.id, votes: 1, proposer: '1' })),
    scheduleSaved: true,
  }
  const plan = { ...dates, timetable: [] }
  room.participants.push({ userId: '2', name: '지민', placeIds: [] })
  let saved = {}
  await page.route('**/*', async (r) => {
    const u = new URL(r.request().url())
    if (u.origin !== new URL(origin).origin) return r.abort()
    if (!u.pathname.startsWith('/api/')) return r.continue()
    if (u.pathname.endsWith('/prep')) {
      if (r.request().method() === 'PUT') {
        await new Promise((resolve) => setTimeout(resolve, 100))
        saved = r.request().postDataJSON()
      }
      return r.fulfill({ json: saved })
    }
    if (u.pathname.includes('/weather/'))
      return r.fulfill({
        json: {
          forecast: [
            { date: dates.startDate, weatherCode: 63, rainProbability: 75, min: 13, max: 20 },
          ],
          airQuality: { pm25: 45 },
        },
      })
    if (u.pathname.endsWith('/tourism/places'))
      return r.fulfill({
        json: { places: [{ id: 'museum', name: '실내 전시관', address: '예시로 1' }] },
      })
    if (u.pathname === '/api/rooms') return r.fulfill({ json: [room] })
    if (u.pathname.endsWith('/route')) return r.fulfill({ json: plan })
    return r.fulfill({
      json: u.pathname.endsWith('/me')
        ? { id: '1', name: '수연' }
        : u.pathname.endsWith('/plan')
          ? { plan }
          : u.pathname.endsWith('/messages')
            ? []
            : u.pathname.endsWith('/prep')
              ? {}
              : room,
    })
  })
  await page.goto(origin + 'trips/demo')
  const hub = page.locator('.prep-hub')
  const button = (name) => hub.getByRole('button', { name, exact: true })
  const open = async () => {
    await page.locator('.tabs button').last().click()
    await hub.locator('.task-list').waitFor()
  }
  const finish = page.locator('.step-navigation button').last()
  const synced = async () => {
    await page.locator('.step-navigation button:last-child:enabled').waitFor()
  }
  await open()
  await button('+ 마스크').click()
  await hub.locator('.task-list input').first().check()
  await hub.locator('.task-list input').nth(1).check()
  await hub.locator('summary').click()
  await button('고정').click()
  await synced()
  assert.equal(saved.checklist.filter((t) => t.done).length, 2)
  assert.ok(saved.packing.some((p) => p.title === '마스크'))
  await button('개인').click()
  await hub.getByPlaceholder('준비물 입력').fill('노트북')
  await hub.locator('.packing-card form button').click()
  await button('공용').click()
  for (const width of [1366, 851, 320, 375]) {
    await page.setViewportSize({ width, height: 850 })
    await page.evaluate(() => window.scrollTo({ top: 0, behavior: 'instant' }))
    assert.ok(
      await hub.evaluate((el) => {
        const all = (selector) => Array.from(el.querySelectorAll(selector))
        const stats = all('.condition-badge')
        return (
          stats.length === 3 &&
          new Set(stats.map((s) => s.offsetTop)).size === 1 &&
          all('.condition-badge svg').every(
            (svg) =>
              svg.getBoundingClientRect().width === 18 && svg.getBoundingClientRect().height === 18,
          ) &&
          all('.condition-badge,.packing-chip,.packing-card form').every(
            (row) => row.scrollWidth <= row.clientWidth + 1,
          ) &&
          all('.packing-chip').every(
            (row) =>
              Math.abs(
                row.querySelector('label').getBoundingClientRect().y +
                  row.querySelector('label').offsetHeight / 2 -
                  row.querySelector('button').getBoundingClientRect().y -
                  row.querySelector('button').offsetHeight / 2,
              ) < 2,
          )
        )
      }),
      String(width),
    )
    if (process.env.SHOT === 'overview' && [1366, 375].includes(width))
      await page.screenshot({ path: '../prep-' + width + '.png', fullPage: true })
    assert.ok(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth))
  }
  await button('공동 체크').click()
  const motion = () =>
    hub.evaluate((el) => [
      getComputedStyle(el.querySelector('.prep-panel')).animationDuration,
      getComputedStyle(el.querySelector('.tab-track'), '::after').transitionDuration,
    ])
  assert.deepEqual(await motion(), ['0.18s', '0.18s'])
  await page.emulateMedia({ reducedMotion: 'reduce' })
  assert.deepEqual(await motion(), ['0s', '0s'])
  for (const width of [1366, 320, 375]) {
    await page.setViewportSize({ width, height: 920 })
    await page.evaluate(() => window.scrollTo({ top: 0, behavior: 'instant' }))
    assert.ok(
      await hub.evaluate(
        (el) => el.scrollWidth <= el.clientWidth && el.querySelector('.add-row').offsetHeight < 60,
      ),
    )
    assert.ok(
      await hub
        .locator('.task-list li')
        .first()
        .evaluate((row) => {
          const margin =
            row.getBoundingClientRect().left +
            2.6 * parseFloat(getComputedStyle(document.documentElement).fontSize)
          return (
            row.querySelector('input').getBoundingClientRect().right < margin &&
            row.querySelector('strong').getBoundingClientRect().left > margin + 4
          )
        }),
    )
    if (process.env.SHOT === 'check' && width !== 320)
      await page.screenshot({ path: '../check-' + width + '.png', fullPage: true })
  }
  await hub.getByPlaceholder('할 일을 입력하세요').fill('표 예매')
  assert.equal(await hub.locator('select').count(), 0)
  await button('상세').click()
  await hub.locator('select').selectOption('2')
  await button('추가').click()
  assert.equal(await hub.locator('.task-list li:last-child strong').innerText(), '표 예매')
  assert.ok(
    await hub
      .locator('.add-row input')
      .first()
      .evaluate(
        (el) =>
          document.activeElement === el &&
          el.getBoundingClientRect().bottom <= innerHeight &&
          el.closest('form').getBoundingClientRect().top >=
            el.closest('section').querySelector('.task-list').getBoundingClientRect().bottom,
      ),
  )
  await button('수정').last().click()
  await hub.getByPlaceholder('할 일을 입력하세요').fill('표 변경')
  await button('저장').click()
  await button('할 일 삭제').last().click()
  await button('예산·정산').click()
  const expense = async (amount) => {
    await hub.getByPlaceholder('지출 항목').fill('저녁')
    await hub.getByPlaceholder('금액').fill(String(amount))
  }
  await expense(101)
  await button('기록').click()
  assert.match(await hub.locator('.settlement-list').innerText(), /보내기 50원/)
  await hub.getByLabel('분담 방식').selectOption({ label: '개별' })
  await expense(200)
  await hub.locator('.shares input').last().fill('200')
  await button('기록').click()
  assert.match(await hub.locator('.settlement-list').innerText(), /보내기 250원/)
  await button('지출 삭제').first().click()
  await button('출발 브리핑').click()
  await hub.getByText('실내 전시관').waitFor()
  await hub.getByLabel('예약번호').fill('K123')
  await hub.getByLabel('예약번호').blur()
  await synced()
  await page.evaluate(() =>
    Object.defineProperty(navigator, 'clipboard', {
      value: {
        writeText: async (value) => {
          window.testCopy = value
        },
      },
    }),
  )
  await hub.locator('#brief-reservation + button').click()
  assert.equal(await page.evaluate(() => window.testCopy), 'K123')
  assert.equal(saved.briefing.reservation, 'K123')
  assert.equal(saved.history.length, 5)
  assert.equal(saved.expenses.length, 1)
  assert.ok(!JSON.stringify(saved).includes('노트북'))
  await page.reload()
  await open()
  await button('개인').click()
  await hub.getByText('노트북').waitFor()
  assert.equal(await hub.locator('.task-list input:checked').count(), 2)
  await finish.click()
  await page.waitForURL(origin + 'trips')
  assert.deepEqual(errors, [])
  console.log('Prep flow passed')
} finally {
  await browser.close()
  await server.close()
}
