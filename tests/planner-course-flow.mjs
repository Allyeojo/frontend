import assert from 'node:assert/strict'
import { chromium } from 'playwright-core'
import { explanation } from './fixtures/final-provider.mjs'

const baseURL = process.env.TEST_APP_URL
assert.ok(baseURL, 'Set TEST_APP_URL to a disposable Haru instance using final-provider.mjs.')
const origin = new URL(baseURL).origin
const browser = await chromium.launch({ channel: 'chrome', headless: true })

try {
  const page = await browser.newPage({ baseURL })
  page.setDefaultTimeout(12000)
  const errors = []
  page.on('pageerror', (error) => errors.push(error.message))
  await page.route('**/*', (route) =>
    new URL(route.request().url()).origin === origin
      ? route.continue()
      : route.fulfill({ status: 204 }),
  )
  await page.goto('/planner?region=gyeongju')
  await page.getByLabel('출발일').fill('2027-01-02')
  await page.getByLabel('여행 기간').selectOption('2')
  const prompt = page.getByLabel('AI 요청 키워드')
  const generate = page.getByRole('button', { name: 'AI 코스 추천', exact: true })
  const apply = page.getByRole('button', { name: '내 일정에 적용', exact: true })
  async function openExplanation() {
    const details = page.locator('details.explanation')
    await details.waitFor()
    if ((await details.getAttribute('open')) === null) await details.locator('summary').click()
  }
  const nextCourse = () =>
    page.waitForResponse(
      (response) =>
        new URL(response.url()).pathname === '/api/recommendations/course' &&
        response.request().method() === 'POST',
    )

  await prompt.fill('여유로운 산책')
  const denied = nextCourse()
  await generate.click()
  assert.equal((await denied).status(), 401)
  assert.equal(await prompt.inputValue(), '여유로운 산책')
  const credentials = {
    name: '코스 추천 테스트',
    email: `course-test-${Date.now()}@example.test`,
    password: 'Local-course-test-123!',
  }
  assert.equal((await page.request.post('/api/members', { data: credentials })).status(), 200)
  let courseCallsAfterLogin = 0
  page.on('request', (request) => {
    if (new URL(request.url()).pathname === '/api/recommendations/course') courseCallsAfterLogin++
  })
  await page.getByRole('button', { name: '로그인하고 추천 받기' }).click()
  await page.getByRole('button', { name: '이메일로 계속하기' }).click()
  await page.getByLabel('이메일', { exact: true }).fill(credentials.email)
  await page.getByLabel('비밀번호', { exact: true }).fill(credentials.password)
  await page.locator('form').getByRole('button', { name: '로그인', exact: true }).click()
  await page.getByText('로그인 전에 입력한 일정과 추천 조건을 복구했어요.').waitFor()
  assert.equal(await prompt.inputValue(), '여유로운 산책')
  assert.equal(await page.getByLabel('출발일').inputValue(), '2027-01-02')
  assert.equal(await page.getByLabel('여행 기간').inputValue(), '2')
  assert.equal(courseCallsAfterLogin, 0)
  const signedIn = nextCourse()
  await generate.click()
  const signedInReply = await signedIn
  assert.equal(signedInReply.status(), 200)
  assert.equal((await signedInReply.json()).mode, 'ai')
  await openExplanation()
  await page.getByText(explanation, { exact: true }).waitFor()
  await apply.click()
  await page.getByRole('list', { name: '방문 순서' }).locator('button.info').first().click()
  const stay = page.getByLabel('체류 시간(분)').first()
  await stay.fill('75')
  await stay.press('Tab')
  await page.getByText('일정이 변경되어 이전 AI 설명을 숨겼어요.').waitFor()
  assert.equal(await page.getByText(explanation, { exact: true }).count(), 0)

  await prompt.fill('설명 미제공 검증')
  const legacy = nextCourse()
  await generate.click()
  const modelCourse = await (await legacy).json()
  assert.equal(modelCourse.mode, 'ai')
  assert.equal(modelCourse.explanation, null)
  await openExplanation()
  await page.getByText('AI가 코스를 반환했지만 추천 설명은 제공하지 않았어요.').waitFor()
  await apply.click()

  await page.getByText('선택한 구간만 다시 추천', { exact: true }).click()
  const partial = nextCourse()
  await page.getByRole('button', { name: '이 구간 다시 추천', exact: true }).click()
  const partialReply = await partial
  const initialIds = modelCourse.days.flatMap((day) => day.places.map((place) => place.id))
  assert.deepEqual(partialReply.request().postDataJSON().excludeIds, initialIds)
  const partialCourse = await partialReply.json()
  assert.equal(partialCourse.mode, 'basic')
  await apply.click()

  const retry = nextCourse()
  await page.getByRole('button', { name: '다시 시도', exact: true }).click()
  const retryReply = await retry
  const request = retryReply.request().postDataJSON()
  const secondDay = modelCourse.days[1]
  assert.equal(request.days, 1)
  assert.equal(request.startDate, modelCourse.days[0].date)
  assert.deepEqual(
    request.excludeIds,
    [...partialCourse.days[0].places, ...secondDay.places].map((place) => place.id),
  )
  assert.equal((await retryReply.json()).mode, 'basic')
  await apply.click()
  await page.getByRole('button', { name: '2일차', exact: true }).click()
  const builder = page.getByRole('region', { name: '일차별 코스 편집' })
  await builder.getByText(secondDay.places[0].name, { exact: true }).waitFor()
  assert.equal(await page.getByRole('button', { name: '일정 저장', exact: true }).isEnabled(), true)
  assert.deepEqual(errors, [])
  console.log(
    'Chrome 코스: 로그인 후 조건 복구, 설명 누락 호환, 편집 후 이전 설명 숨김, 부분 구간 재시도와 다른 날짜 유지 통과',
  )
} finally {
  await browser.close()
}
