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
  const plan = {
    ...dates,
    name: '천년 고도, 경주 산책',
    notes: {
      p0: '입장 예약 확인',
      p1: '메모가 길어도 모든 내용을 볼 수 있어야 해요. '.repeat(20) + '마지막 문장',
    },
    places,
    finalized: true,
    ids: room.confirmedIds,
    estimate: '예상 일정',
    timetable: places.map((p, i) => ({
      placeId: p.id,
      date: i === 4 ? '2027-04-10' : dates.startDate,
      arrival: 10 + i * 2 + ':00',
      departure: 11 + i * 2 + ':00',
      stay: 60,
      travelMinutes: i ? 15 : 0,
    })),
  }
  await page.route('**/*', (r) => {
    const u = new URL(r.request().url())
    if (u.origin !== new URL(origin).origin) return r.abort()
    if (!u.pathname.startsWith('/api/')) return r.continue()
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
  const mini = page.locator('.mini'),
    days = page.locator('.day-tabs button')
  await mini.waitFor()
  for (const width of [1366, 375, 320]) {
    await page.setViewportSize({ width, height: 850 })
    await page.evaluate(() => document.fonts.ready)
    await page.waitForFunction(() => {
      const b = document.querySelector('.tabs [aria-current]').getBoundingClientRect()
      return b.left >= 0 && b.right <= innerWidth
    })
    assert.equal(
      await page
        .locator('.tabs button')
        .evaluateAll((buttons) => new Set(buttons.map((b) => b.offsetTop)).size),
      1,
    )
    assert.equal(await page.locator('.manage').evaluate((el) => el.open), false)
    assert.ok(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth))
    assert.ok(
      await page.evaluate(
        () =>
          document.querySelector('.step-navigation').getBoundingClientRect().top >=
          document.querySelector('.stage').getBoundingClientRect().bottom - 1,
      ),
    )
    if (process.env.SHOT && width !== 320)
      await page.screenshot({
        path: '../brochure-' + width + '.png',
        animations: 'disabled',
        fullPage: true,
      })
  }
  await days.nth(1).click()
  assert.match(await mini.innerText(), /첨성대/)
  await days.first().click()
  const height = await page.locator('.stage').evaluate((el) => el.offsetHeight)
  await mini.click()
  const book = page.locator('dialog.reader[open]')
  const pager = book.locator('.page-bar button')
  await book.waitFor()
  assert.equal(await page.locator('.stage').evaluate((el) => el.offsetHeight), height)
  const fits = async () => {
    for (const box of await book
      .locator('.leaves,button,.day-picker')
      .evaluateAll((els) => els.map((el) => el.getBoundingClientRect().toJSON()))) {
      const { width, height } = page.viewportSize()
      assert.ok(
        box.left >= -1 && box.top >= -1 && box.right <= width + 1 && box.bottom <= height + 1,
        JSON.stringify(box),
      )
    }
  }
  await fits()
  assert.ok(await pager.first().isDisabled())
  await book.locator('.overview .paper').waitFor()
  await pager.last().click()
  await book.locator('.leaf-leave-active').waitFor({ state: 'hidden' })
  await pager.last().click()
  await book.locator('.leaf-leave-active').waitFor()
  await book.locator('.leaf-leave-active').waitFor({ state: 'hidden' })
  assert.equal(await book.locator('h2').innerText(), '불국사')
  assert.ok(await book.locator('.columns').evaluate((el) => el.scrollWidth > el.clientWidth))
  await page.keyboard.press('ArrowRight')
  await page.waitForFunction(() => document.querySelector('.columns').scrollLeft > 0)
  await pager.first().click()
  await pager.first().click()
  await book.locator('.reverse .leaf-leave-active').waitFor()
  await book.locator('.leaf-leave-active').waitFor({ state: 'hidden' })
  await page.emulateMedia({ reducedMotion: 'reduce' })
  await pager.first().click()
  await book.locator('.overview .paper').waitFor()
  await book.locator('.leaf-leave-active').waitFor({ state: 'hidden' })
  assert.equal(await book.locator('.four .story').count(), 4)
  await book.locator('.four .food').waitFor()
  for (const width of [375, 1366, 568]) {
    await page.setViewportSize({ width, height: width === 568 ? 320 : 850 })
    await fits()
    assert.ok(
      await book.locator('.paper').evaluate((el) => {
        const bounds = el.getBoundingClientRect()
        const area = el.closest('.leaves').getBoundingClientRect()
        return bounds.top >= area.top - 1 && bounds.bottom <= area.bottom + 1
      }),
    )
    if (process.env.SHOT && width !== 568)
      await page.screenshot({ path: '../reader-' + width + '.png', animations: 'disabled' })
  }
  await page.setViewportSize({ width: 375, height: 810 })
  await book.locator('select').selectOption('1')
  await pager.last().click()
  const leaves = book.locator('.leaves')
  await leaves.evaluate((el) => {
    const point = (clientX) => new Touch({ identifier: 1, target: el, clientX, clientY: 180 })
    el.dispatchEvent(new TouchEvent('touchstart', { touches: [point(250)] }))
    el.dispatchEvent(new TouchEvent('touchend', { changedTouches: [point(70)] }))
  })
  await book.getByText('자유 일정', { exact: true }).waitFor()
  assert.ok(await pager.last().isDisabled())
  await page.evaluate(() => {
    window.print = () => (window.printCalled = true)
  })
  await book.getByRole('button', { name: '인쇄 / PDF 저장' }).click()
  await page.waitForFunction(() => window.printCalled)
  await page.emulateMedia({ media: 'print' })
  assert.equal(await page.locator('.day-sheet:visible').count(), 3)
  assert.equal(
    await page.locator('.step-navigation:visible,.mini:visible,.planner-head:visible').count(),
    0,
  )
  const pdf = await page.pdf({ format: 'A4' })
  assert.ok(pdf.length > 10000)
  assert.equal(pdf.toString('latin1').match(/\/Type\s*\/Page\b/g)?.length, 3)
  await page.emulateMedia({ media: 'screen' })
  await page.keyboard.press('Escape')
  await book.waitFor({ state: 'hidden' })
  await mini.waitFor()
  await page.locator('.step-navigation button').last().click()
  await page.locator('#room-stage-4').waitFor()
  await page.locator('.step-navigation button').first().click()
  await mini.click()
  await book.getByRole('button', { name: '일정 수정' }).click()
  await page.locator('#room-stage-2').waitFor()
  assert.deepEqual(errors, [])
  console.log('Brochure flow passed')
} finally {
  await browser.close()
  await server.close()
}
