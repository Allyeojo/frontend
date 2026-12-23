import assert from 'node:assert/strict'
import { chromium } from 'playwright-core'

const baseURL = process.env.TEST_APP_URL
assert.ok(baseURL, 'Set TEST_APP_URL to a disposable Haru instance initialized with travel-fixtures.sql.')
const origin = new URL(baseURL).origin
assert.equal(new URL(baseURL).hostname, '127.0.0.1', 'Use a disposable loopback instance.')

const browser = await chromium.launch({ channel: 'chrome', headless: true })
try {
  const page = await browser.newPage({ baseURL, viewport: { width: 1200, height: 900 } })
  page.setDefaultTimeout(10000)
  const errors = []
  page.on('pageerror', (error) => errors.push(error.message))
  await page.route('**/*', (route) =>
    new URL(route.request().url()).origin === origin ? route.continue() : route.abort(),
  )
  const email = crypto.randomUUID() + '@example.test'
  let password = 'fixture-password-123'
  const account = page.locator('.account-card')
  const fillCredentials = async () => {
    await account.getByLabel('이메일', { exact: true }).fill(email)
    await account.getByLabel('비밀번호', { exact: true }).fill(password)
  }
  const login = async () => {
    const emailButton = account.getByRole('button', { name: '이메일로 계속하기' })
    if (await emailButton.isVisible()) await emailButton.click()
    await fillCredentials()
    await account.locator('form').getByRole('button', { name: '로그인', exact: true }).click()
  }

  await page.goto('/trips/new')
  const next = (url) => url.pathname === '/account' && url.searchParams.get('next') === '/trips/new'
  await page.waitForURL(next)
  await account.getByRole('button', { name: '이메일로 계속하기' }).click()
  await account.getByRole('navigation', { name: '계정 메뉴' })
    .getByRole('button', { name: '회원가입' }).click()
  await fillCredentials()
  await account.getByLabel('이름', { exact: true }).fill('브라우저 테스트 여행자')
  await account.locator('form').getByRole('button', { name: '회원가입', exact: true }).click()
  const recovery = account.locator('.recovery strong')
  await recovery.waitFor()
  const recoveryCode = await recovery.textContent()
  await account.getByRole('button', { name: '보관 완료' }).click()
  await login()
  await page.waitForURL((url) => url.pathname === '/trips/new')
  await page.goto('/account')
  await account.getByLabel('이름', { exact: true }).fill('수정한 여행자')
  await account.getByRole('button', { name: '변경 사항 저장' }).click()
  await account.getByText('이름을 변경했습니다.').waitFor()
  await page.reload()
  assert.equal(await account.getByLabel('이름', { exact: true }).inputValue(), '수정한 여행자')
  await account.getByRole('button', { name: '로그아웃', exact: true }).click()
  await page.goto('/forgot-password')
  await account.getByLabel('이메일', { exact: true }).fill(email)
  await account.getByLabel('복구 코드', { exact: true }).fill(recoveryCode)
  password = 'fixture-password-reset'
  await account.getByLabel('새 비밀번호', { exact: true }).fill(password)
  await account.getByRole('button', { name: '비밀번호 재설정', exact: true }).click()
  await account.getByText('로그인해 주세요.').waitFor()
  await login()
  await account.getByRole('heading', { name: '내 계정' }).waitFor()

  const catalog = await (await page.request.get('/api/catalog?region=seongsu')).json()
  const forest = catalog.places.find((place) => place.id === 'forest')
  assert.ok(forest, 'The disposable catalog must contain 서울숲.')
  let failSearch = false
  await page.route('**/api/tourism/places?**', (route) => {
    const search = new URL(route.request().url()).searchParams
    if (failSearch) return route.fulfill({ status: 502, json: { message: '테스트 공급자 장애' } })
    const places = search.get('keyword') === '없는 장소'
      ? []
      : [{ ...forest, category: search.get('category') || forest.category }]
    return route.fulfill({ json: { places, total: places.length, hasNext: false } })
  })
  await page.goto('/explore?region=seongsu&sort=name')
  const add = page.getByRole('button', { name: '서울숲 일정에 추가', exact: true })
  await add.waitFor()
  for (const category of ['관광지', '숙박', '음식점', '문화시설', '공연', '여행코스', '쇼핑']) {
    const result = page.waitForResponse((response) =>
      new URL(response.url()).searchParams.get('category') === category && response.status() === 200,
    )
    await page.getByRole('button', { name: category, exact: true }).click()
    await result
    await add.waitFor()
  }
  const keyword = page.getByLabel('키워드', { exact: true })
  const search = page.getByRole('button', { name: '검색', exact: true })
  await keyword.fill('없는 장소')
  await search.click()
  await page.getByText('조건에 맞는 여행지가 없어요').waitFor()
  failSearch = true
  await keyword.fill('서울숲')
  await search.click()
  const alert = page.getByRole('alert').filter({ hasText: '테스트 공급자 장애' })
  await alert.waitFor()
  failSearch = false
  await alert.getByRole('button', { name: '다시 불러오기' }).click()
  await page.getByRole('button', { name: /일정에 추가/ }).first().waitFor()
  await page.setViewportSize({ width: 390, height: 844 })
  assert.ok(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth))
  await page.setViewportSize({ width: 1200, height: 900 })
  // Clear the keyword so its one-result detail panel does not cover the itinerary.
  await keyword.fill('')
  await search.click()
  await add.click()
  await page.getByRole('button', { name: '일정 추천에서 계속 편집' }).click()
  await page.getByLabel('출발일', { exact: true }).fill('2030-06-10')
  await page.getByRole('button', { name: '일정 저장', exact: true }).click()
  const save = page.getByRole('dialog', { name: '일정 저장' })
  await save.getByLabel('일정 이름').fill('통합 확인 코스')
  await save.getByRole('button', { name: '저장하기' }).click()
  await save.waitFor({ state: 'hidden' })
  await page.reload()
  await page.getByRole('button', { name: '저장한 일정' }).click()
  page.once('dialog', (dialog) => dialog.accept())
  await page.getByRole('button', { name: /^통합 확인 코스 1곳/ }).click()
  await page.getByText('통합 확인 코스 일정을 열었습니다.').waitFor()
  assert.equal(await page.getByLabel('출발일', { exact: true }).inputValue(), '2030-06-10')

  await page.goto('/qna/new')
  await page.getByLabel('제목', { exact: true }).fill('통합 확인 질문')
  await page.getByLabel('내용', { exact: true }).fill('여행 일정은 어디서 확인하나요?')
  await page.getByRole('button', { name: '글 등록' }).click()
  await page.waitForURL(/\/qna\/(?!new)[^/]+$/)
  await page.reload()
  await page.getByRole('heading', { name: '통합 확인 질문' }).waitFor()
  await page.goto('/not-a-page')
  await page.getByRole('heading', { name: '페이지를 찾을 수 없습니다' }).waitFor()
  assert.deepEqual(errors, [])
  console.log('브라우저 통합 테스트: 로그인 복귀, 프로필·비밀번호 복구, 탐색·저장·재조회, 커뮤니티 통과')
} finally {
  await browser.close()
}

// The existing room suite covers two accounts, proposals, voting, mobile confirmation and chat.
await import('./room-flow.mjs')
await import('./community-flow.mjs')
