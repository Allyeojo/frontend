import assert from 'node:assert/strict'
import { chromium } from 'playwright-core'

const baseURL = process.env.TEST_APP_URL
assert.ok(baseURL, 'Set TEST_APP_URL to a disposable Haru server.')
const origin = new URL(baseURL).origin
assert.equal(new URL(baseURL).hostname, '127.0.0.1', 'Use a disposable loopback instance.')

const browser = await chromium.launch({ channel: 'chrome', headless: true })
try {
  async function traveler(name, signedIn = true) {
    const page = await browser.newPage({
      baseURL,
      viewport: { width: 320, height: 760 },
      serviceWorkers: 'block',
    })
    page.setDefaultTimeout(10000)
    await page.route('**/*', (route) =>
      new URL(route.request().url()).origin === origin ? route.continue() : route.abort(),
    )
    const credentials = { name, email: crypto.randomUUID() + '@example.test', password: 'testing123' }
    assert.equal((await page.request.post('/api/members', { data: credentials })).status(), 200)
    if (signedIn)
      assert.equal((await page.request.post('/api/session', { data: credentials })).status(), 200)
    return { page, credentials }
  }

  const { page: a } = await traveler('질문 작성자')
  const { page: b, credentials } = await traveler('답변 작성자', false)
  const { page: c } = await traveler('동행 여행자')
  const title = '커뮤니티 일정 질문 ' + crypto.randomUUID().slice(0, 8)
  const firstAnswer = '서울숲에서 시작하는 게 좋아요.'
  const acceptedAnswer = '걷기 편한 길은 강변 산책로예요.'
  const reply = '산책로로 가볼게요. 고마워요!'

  await a.goto('/qna?region=seongsu&category=질문')
  await a.getByRole('link', { name: '글 쓰기' }).click()
  await a.getByRole('heading', { name: '글 쓰기', exact: true }).waitFor()
  await a.getByLabel('지역 (선택)', { exact: true }).selectOption('seongsu')
  await a.getByLabel('제목', { exact: true }).fill(title)
  await a.getByLabel('내용', { exact: true }).fill('성수에서 걷기 편한 곳이 어디인가요?')
  await a.getByRole('button', { name: '글 등록', exact: true }).click()
  await a.getByRole('heading', { name: title, exact: true }).waitFor()
  const path = new URL(a.url()).pathname

  await c.goto(path)
  await c.getByLabel('댓글 내용', { exact: true }).fill(firstAnswer)
  await c.getByRole('button', { name: '댓글 등록', exact: true }).press('Enter')
  await c.getByText(firstAnswer, { exact: true }).waitFor()

  await b.goto(path)
  await b.getByLabel('댓글 내용', { exact: true }).fill(acceptedAnswer)
  await b.getByRole('button', { name: '댓글 등록', exact: true }).click()
  await b.waitForURL((url) => url.pathname === '/account')
  await b.getByRole('button', { name: '이메일로 계속하기' }).click()
  await b.getByLabel('이메일', { exact: true }).fill(credentials.email)
  await b.getByLabel('비밀번호', { exact: true }).fill(credentials.password)
  await b.locator('form').getByRole('button', { name: '로그인', exact: true }).click()
  await b.getByText('로그인 전 입력을 복구했어요.', { exact: false }).waitFor()
  assert.equal(await b.getByLabel('댓글 내용', { exact: true }).inputValue(), acceptedAnswer)
  assert.equal(await b.getByRole('heading', { name: '댓글 1', exact: true }).count(), 1)
  await b.getByRole('button', { name: '댓글 등록', exact: true }).click()
  await b.getByText(acceptedAnswer, { exact: true }).waitFor()
  assert.equal(await b.evaluate(() => sessionStorage.getItem('haru.loginDraft')), null)

  await a.reload()
  const selected = a.locator('article.comment').filter({ hasText: acceptedAnswer })
  await selected.getByRole('button', { name: '답글', exact: true }).click()
  await a.getByLabel('답변 작성자님에게 답글', { exact: true }).fill(reply)
  await a.getByRole('button', { name: '답글 등록', exact: true }).click()
  await a.getByText(reply, { exact: true }).waitFor()
  await selected.getByRole('button', { name: '채택', exact: true }).click()
  await selected.getByText('채택된 댓글', { exact: true }).waitFor()
  assert.ok(await a.locator('article.comment').first().getByText(acceptedAnswer).isVisible())

  await b.reload()
  const post = b.locator('article.post')
  await post.getByRole('button', { name: '좋아요 0', exact: true }).click()
  await post.getByRole('button', { name: '좋아요 1', exact: true, pressed: true }).waitFor()
  await post.getByRole('button', { name: '좋아요 1', exact: true }).click()
  await post.getByRole('button', { name: '좋아요 0', exact: true, pressed: false }).click()
  const replyCard = b.locator('article.comment').filter({ hasText: reply })
  await replyCard.getByRole('button', { name: '좋아요 0', exact: true }).click()
  await replyCard.getByRole('button', { name: '좋아요 1', exact: true, pressed: true }).waitFor()
  assert.ok(await b.evaluate(() => document.documentElement.scrollWidth <= innerWidth))

  await a.getByRole('link', { name: '글 목록' }).click()
  const row = a.getByRole('link').filter({ has: a.getByRole('heading', { name: title, exact: true }) })
  await row.getByText('해결됨', { exact: true }).waitFor()
  await row.getByText('댓글 3', { exact: true }).waitFor()
  await row.getByText('좋아요 1', { exact: true }).waitFor()
  assert.equal(new URL(a.url()).searchParams.get('region'), 'seongsu')

  await a.getByRole('button', { name: '내가 쓴 글', exact: true }).click()
  await row.waitFor()
  await b.getByRole('link', { name: '글 목록' }).click()
  await b.getByRole('button', { name: '댓글 단 글', exact: true }).click()
  await b.getByRole('heading', { name: title, exact: true }).waitFor()
  console.log('커뮤니티: 질문 → 두 여행자 댓글 → 답글·채택 → 좋아요 → 목록 집계와 내 활동 통과')
} finally {
  await browser.close()
}
