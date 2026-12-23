import assert from 'node:assert/strict'
import { chromium } from 'playwright-core'

const baseURL = process.env.TEST_APP_URL
assert.ok(baseURL, 'Set TEST_APP_URL to a disposable Haru instance using final-provider.mjs.')
const origin = new URL(baseURL).origin
const browser = await chromium.launch({ channel: 'chrome', headless: true })

try {
  const context = await browser.newContext({ baseURL })
  const page = await context.newPage()
  page.setDefaultTimeout(12000)
  const errors = []
  const catalogReads = []
  page.on('pageerror', (error) => errors.push(error.message))
  page.on('request', (request) => {
    const url = new URL(request.url())
    if (url.pathname.startsWith('/api/catalog'))
      catalogReads.push(decodeURIComponent(url.pathname + url.search))
  })
  await page.route('**/*', (route) =>
    new URL(route.request().url()).origin === origin
      ? route.continue()
      : route.fulfill({ status: 204 }),
  )
  const failedPreviews = []
  page.on('response', (response) => {
    if (new URL(response.url()).pathname === '/api/plans/preview' && !response.ok())
      failedPreviews.push(response.status())
  })
  const visits = page.getByRole('list', { name: '방문 순서' }).locator('button.info')
  async function expectVisits(names) {
    for (const [i, name] of names.entries()) await visits.nth(i).getByText(name).first().waitFor()
    assert.equal(await visits.count(), names.length)
  }
  const day = (n) => page.getByRole('button', { name: n + '일차', exact: true }).click()

  // The anchor place opens from its ID, without the full catalog.
  await page.goto('/planner?region=gyeongju&anchor=museum')
  await expectVisits(['국립경주박물관'])
  // Visit times need the region too, whichever response arrives first.
  await visits.first().getByText('10:00').waitFor()
  assert.deepEqual(catalogReads.splice(0).sort(), [
    '/api/catalog/options',
    '/api/catalog/places?ids=museum',
  ])
  await page.getByRole('button', { name: '＋ 장소 담기' }).click()
  await page.getByRole('region', { name: '장소 찾기' }).getByText('불국사', { exact: true }).waitFor()
  assert.deepEqual(catalogReads.splice(0), ['/api/catalog?region=gyeongju'])

  // A two-day course from Explore keeps its days and order, also across login.
  await page.goto('/explore?region=seongsu&sort=name')
  const rows = (await (await page.request.get('/api/catalog?region=seongsu')).json()).places
  const place = (id) => rows.find((row) => row.id === id)
  await page.evaluate((plan) => sessionStorage.setItem('haru.exploreTray', plan), JSON.stringify({
    index: 0,
    region: 'seongsu',
    days: [['space', 'forest'], ['street', 'atelier']].map((ids) => ({
      date: '', places: ids.map(place), start: '10:00', notes: {}, stays: {},
    })),
  }))
  await page.reload()
  page.on('dialog', (dialog) => dialog.accept())
  await page.getByRole('button', { name: /일정 추천에서 계속 편집/ }).click()
  await expectVisits(['성수연방', '서울숲', '서울숲 카페거리', '성수 수제화거리'])
  await page.getByLabel('출발일').fill('2027-01-02')
  await page.getByLabel('출발일').press('Tab')
  await day(1)
  await expectVisits(['성수연방', '서울숲'])
  await day(2)
  await expectVisits(['서울숲 카페거리', '성수 수제화거리'])

  // A course that already has dates gets its visit times without any edit.
  await page.goto('/explore?region=seongsu&sort=name')
  await page.evaluate(() => {
    const plan = JSON.parse(sessionStorage.getItem('haru.exploreTray'))
    plan.days.forEach((day, i) => (day.date = '2027-01-0' + (i + 2)))
    sessionStorage.setItem('haru.exploreTray', JSON.stringify(plan))
  })
  await page.reload()
  await page.getByRole('button', { name: /일정 추천에서 계속 편집/ }).click()
  await expectVisits(['성수연방', '서울숲'])
  await visits.first().getByText('10:00').waitFor()

  const credentials = {
    name: '플래너 장소 테스트',
    email: `planner-places-${Date.now()}@example.test`,
    password: 'Local-planner-test-123!',
  }
  assert.equal((await page.request.post('/api/members', { data: credentials })).status(), 200)
  await page.getByRole('button', { name: '일정 저장', exact: true }).click()
  await page.getByRole('dialog').getByRole('button', { name: '저장하기', exact: true }).click()
  await page.getByRole('button', { name: '이메일로 계속하기' }).click()
  await page.getByLabel('이메일', { exact: true }).fill(credentials.email)
  await page.getByLabel('비밀번호', { exact: true }).fill(credentials.password)
  await page.locator('form').getByRole('button', { name: '로그인', exact: true }).click()
  await page.getByText(/로그인 전에 편집한 일정을 복구했어요/).waitFor()
  assert.equal(await page.getByLabel('출발일').inputValue(), '2027-01-02')
  await page.getByRole('dialog').getByRole('button', { name: '저장하기', exact: true }).click()
  await page.getByText(/일정을 저장했습니다/).waitFor()
  const plans = async () => (await page.request.get('/api/plans')).json()
  const [first] = await plans()
  assert.deepEqual(first.ids, ['space', 'forest', 'street', 'atelier'])
  assert.deepEqual(first.visitDates, {
    space: '2027-01-02', forest: '2027-01-02', street: '2027-01-03', atelier: '2027-01-03',
  })

  // Opening it on a fresh page of another region loads exactly its places.
  catalogReads.length = 0
  await page.goto('/planner?region=gyeongju')
  const open = async () => {
    await page.getByRole('button', { name: '저장한 일정' }).click()
    await page.getByRole('dialog').locator('.row-link').click()
  }
  await page.route('**/api/catalog/places?**', (route) => route.fulfill({ status: 503, json: {} }))
  await open()
  await page.getByRole('dialog').getByText('일정의 장소 정보를 불러오지 못했어요. 다시 시도해 주세요.').waitFor()
  assert.equal(await visits.count(), 0)
  await page.unroute('**/api/catalog/places?**')
  await page.getByRole('dialog').locator('.row-link').click()
  await day(1)
  await expectVisits(['성수연방', '서울숲'])
  await day(2)
  await expectVisits(['서울숲 카페거리', '성수 수제화거리'])
  assert.equal(await page.getByLabel('출발일').inputValue(), '2027-01-02')
  assert.equal(await page.getByLabel('여행 기간').inputValue(), '2')
  assert.ok(catalogReads.includes('/api/catalog/places?ids=space,forest,street,atelier'))
  await page.getByRole('button', { name: '일정 저장', exact: true }).click()
  await page.getByRole('dialog').getByRole('button', { name: '저장하기', exact: true }).click()
  await page.getByText(/일정을 저장했습니다/).waitFor()
  const [again] = await plans()
  assert.equal(again.version, first.version + 1)
  assert.deepEqual([again.ids, again.visitDates], [first.ids, first.visitDates])

  // Leaving while the places load must not reopen the schedule on the next screen.
  await page.goto('/explore?region=gyeongju')
  await page.getByRole('link', { name: '일정 추천', exact: true }).first().click()
  let release
  const held = new Promise((resolve) => (release = resolve))
  await page.route('**/api/catalog/places?**', async (route) => {
    await held
    await route.continue()
  })
  await open()
  await page.evaluate(() => history.back())
  await page.waitForURL((url) => url.pathname === '/explore')
  const left = page.url()
  release()
  await page.waitForTimeout(500)
  assert.equal(page.url(), left)

  assert.ok(!catalogReads.includes('/api/catalog'), 'The planner must not read the whole catalog.')
  assert.deepEqual(failedPreviews, [])
  assert.deepEqual(errors, [])
  console.log('Chrome 플래너: ID로 장소 조회, 탐색 일정 가져오기, 로그인 복구, 여러 일차 저장·재열기 통과')
} finally {
  await browser.close()
}
