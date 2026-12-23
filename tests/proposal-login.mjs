import assert from 'node:assert/strict'
import { createServer } from 'vite'
import { chromium } from 'playwright-core'

process.env.VITE_API_BASE_URL = '/api'
process.env.VITE_GOOGLE_MAPS_API_KEY = ''
const server = await createServer({ server: { host: '127.0.0.1', port: 0 } })
await server.listen()
const browser = await chromium.launch({ channel: 'chrome', headless: true })
try {
  const page = await browser.newPage()
  page.setDefaultTimeout(5000)
  const origin = server.resolvedUrls.local[0]
  const url = new URL('/explore?region=6&keyword=busan', origin).href
  const places = ['해운대', '광안리', '동백섬'].map((name, i) => ({
    name,
    id: 'p' + i,
    region: 'busan',
    minutes: 60,
    lat: 35.1 + i / 100,
    lng: 129.1,
    category: '관광지',
    reason: '부산',
  }))
  let member = null
  let submitted = null
  await page.route('**/*', async (route) => {
    const request = route.request()
    const { origin: host, pathname } = new URL(request.url())
    if (host !== new URL(origin).origin) return route.fulfill({ status: 204 })
    if (!pathname.startsWith('/api/')) return route.continue()
    let data = null
    if (pathname === '/api/tourism/places') data = { places, total: 3, hasNext: false }
    if (pathname === '/api/tourism/districts') data = []
    if (pathname === '/api/session' && request.method() === 'POST')
      member = data = { name: '테스트', email: 'test@example.org' }
    if (pathname === '/api/members/me') data = member
    if (pathname === '/api/rooms')
      data = [
        {
          id: 'r1',
          name: '부산 여행',
          region: 'busan',
          participants: [],
          confirmedIds: [],
          candidates: [],
          supportsBatchProposals: true,
        },
      ]
    if (pathname === '/api/rooms/r1/candidates') {
      submitted = request.postDataJSON().placeIds
      data = { addedCount: submitted.length }
    }
    return route.fulfill({ json: data })
  })
  await page.goto(url)
  await page.getByLabel('탐색 출발일', { exact: true }).fill('2027-03-01')
  const add = (name) => page.getByLabel(name + ' 일정에 추가').click()
  const back = page.getByRole('button', { name: '← 내 일정으로 돌아가기' })
  await add('해운대')
  await back.click()
  const homeUrl = page.url()
  await page.locator('.itinerary-header button').filter({ hasText: '추가' }).click()
  await page.getByRole('searchbox', { name: '키워드' }).fill('busan')
  await page.getByRole('button', { name: '검색', exact: true }).click()
  await back.waitFor()
  await add('동백섬')
  await add('광안리')
  await back.click()
  await page.locator('.handle').last().waitFor()
  const handles = page.locator('.handle')
  const first = await handles.first().boundingBox()
  const last = await handles.last().boundingBox()
  await page.mouse.move(first.x + 12, first.y + 12)
  await page.mouse.down()
  await page.mouse.move(last.x + 12, last.y + 12, { steps: 8 })
  await page.mouse.up()
  await page.locator('.stop').first().getByText('광안리').waitFor()
  await handles.last().press('ArrowUp')
  await page.locator('.stop').first().getByText('동백섬').waitFor()
  await page.locator('.send').click()
  await page.locator('dialog[open] a[href*="login"]').click()
  await page.waitForURL('**/account?**')
  await page.reload()
  await page.locator('.email-button').click()
  await page.locator('input[type=email]').fill('test@example.org')
  await page.locator('input[type=password]').fill('examplePassword123!')
  await page.locator('button.submit').click()
  await page.waitForURL(homeUrl)
  await page.locator('input[name=room]').check()
  assert.match(await page.locator('.summary').innerText(), /Day 2 .*2027-03-01.*2027-03-02/)
  assert.equal(submitted, null)
  assert.deepEqual(await page.locator('.summary li').allTextContents(), ['1동백섬', '2광안리'])
  await page.getByText('2곳 투표 후보로 제안하기').click()
  await page.locator('.flying .pocket').waitFor()
  await page.getByText('투표 후보로 2곳을 등록했어요.').waitFor()
  assert.deepEqual(submitted, ['p2', 'p1'])
  await page.getByText('이 여행방으로 이동할까요?').waitFor()
  assert.equal(
    await page.getByText('여행방으로 이동', { exact: true }).getAttribute('href'),
    '/trips/r1',
  )
  await page.getByText('계속 둘러보기').click()
  await page.locator('dialog[open]').waitFor({ state: 'hidden' })
  assert.equal(page.url(), homeUrl)
  await page.reload()
  await page.getByRole('button', { name: 'Day 1', exact: true }).click()
  await page.locator('.itinerary .place').filter({ hasText: '해운대' }).waitFor()
  assert.equal(await page.locator('dialog[open]').count(), 0)
  console.log('Proposal login passed')
} finally {
  await browser.close()
  await server.close()
}
