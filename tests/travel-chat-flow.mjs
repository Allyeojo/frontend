import assert from 'node:assert/strict'
import { chromium } from 'playwright-core'

const baseURL = process.env.TEST_APP_URL
assert.ok(baseURL, 'Set TEST_APP_URL to a disposable Haru server.')
const origin = new URL(baseURL).origin
const liveGms = process.env.TEST_CHAT_GMS === '1'
if (liveGms) {
  assert.equal(new URL(baseURL).hostname, '127.0.0.1', 'Use a loopback server with disposable travel fixtures.')
}

async function checkGmsReplies(page, input, send, log) {
  const scenarios = [
    {
      name: '단일 검색',
      question: '부산 관광지를 추천해 주세요. 관광지 검색 도구만 한 번 호출해 주세요.',
      expected: ['푸른 바닷길'],
    },
    {
      name: '검색·상세 연쇄',
      question: '부산 관광지를 다시 검색해 주세요. 검색 결과의 장소 ID로 상세 도구를 호출한 뒤 장소명, 주소와 현재 기온을 알려 주세요.',
      expected: ['푸른 바닷길', '시연로 18', '19'],
    },
  ]

  for (const [index, scenario] of scenarios.entries()) {
    await input.fill(scenario.question)
    const responsePromise = page.waitForResponse(
      (response) => new URL(response.url()).pathname === '/api/chat' && response.request().method() === 'POST',
      { timeout: 120000 },
    )
    await send.click()
    const response = await responsePromise
    assert.equal(response.status(), 200, scenario.name)
    const { answer } = await response.json()
    assert.ok(typeof answer === 'string' && answer.trim(), scenario.name)
    const reply = log.locator('article').nth(index * 2 + 1)
    await reply.getByText('AI 여행 도우미', { exact: true }).waitFor()
    assert.ok((await reply.textContent()).includes(answer), 'The chat rendered the API answer.')
    for (const expected of scenario.expected) {
      assert.ok(answer.includes(expected), `${scenario.name} 응답에 테스트 데이터 ${expected} 포함`)
    }
    console.log(`Chrome GMS ${scenario.name}: HTTP 200, 화면 답변 확인 (${scenario.expected.join(', ')})`)
  }
}

async function checkMockReplies(page, input, send, log) {
  assert.ok(await send.isDisabled())
  await input.fill('부산 관광지를 추천해 주세요.')
  await input.press('Enter')
  await log.getByText('답변을 준비하고 있어요…').waitFor()
  assert.ok(await send.isDisabled())
  await log.getByText('부산에서는 푸른 바닷길을 추천해요.').waitFor()

  await input.fill('주소와')
  await input.press('Shift+Enter')
  assert.equal(await input.getAttribute('type'), 'text')
  assert.equal(await input.inputValue(), '주소와')
  await input.fill('주소와 현재 날씨도 알려줘.')
  await send.press('Enter')
  await log.getByText('푸른 바닷길은 부산 해운대구 시연로 18에 있고, 현재 19도예요.').waitFor()
  assert.deepEqual(
    await log.locator('article strong').allTextContents(),
    ['나', 'AI 여행 도우미', '나', 'AI 여행 도우미'],
  )
  await input.fill('오류 검증')
  await send.press('Enter')
  await page.getByRole('alert').getByText(/AI 여행 도우미가 응답하지 못했어요/).waitFor()
  assert.equal(await input.inputValue(), '오류 검증')
}

const browser = await chromium.launch({ channel: 'chrome', headless: true })
try {
  const page = await browser.newPage({ baseURL, viewport: { width: 390, height: 844 } })
  page.setDefaultTimeout(15000)
  const pageErrors = []
  let sends = 0
  page.on('pageerror', (error) => pageErrors.push(error.message))
  page.on('request', (request) => {
    if (new URL(request.url()).pathname === '/api/chat' && request.method() === 'POST') sends++
  })
  await page.route('**/*', (route) =>
    new URL(route.request().url()).origin === origin ? route.continue() : route.fulfill({ status: 204 }),
  )
  if (!liveGms) {
    await page.route(origin + '/api/chat', async (route) => {
      const { question, history } = route.request().postDataJSON()
      if (question === '오류 검증') {
        await route.fulfill({ status: 503, json: { message: 'AI 여행 도우미가 응답하지 못했어요.' } })
      } else if (question === '부산 관광지를 추천해 주세요.') {
        assert.deepEqual(history, [])
        await new Promise((resolve) => setTimeout(resolve, 250))
        await route.fulfill({ json: { answer: '부산에서는 푸른 바닷길을 추천해요.' } })
      } else {
        assert.deepEqual(history, [
          { role: 'user', text: '부산 관광지를 추천해 주세요.' },
          { role: 'assistant', text: '부산에서는 푸른 바닷길을 추천해요.' },
        ])
        await route.fulfill({ json: { answer: '푸른 바닷길은 부산 해운대구 시연로 18에 있고, 현재 19도예요.' } })
      }
    })
  }
  await page.goto('/chat')
  await page.waitForURL((url) => url.pathname === '/account' && url.searchParams.get('next') === '/chat')
  const data = { name: '챗봇 검증', email: crypto.randomUUID() + '@example.test', password: 'testing123' }
  assert.equal((await page.request.post('/api/members', { data })).status(), 200)
  assert.equal((await page.request.post('/api/session', { data })).status(), 200)
  await page.goto('/chat')

  const main = page.locator('main')
  const input = main.getByLabel('여행 질문', { exact: true })
  const send = main.getByRole('button', { name: '전송', exact: true })
  const log = main.getByRole('log')
  if (liveGms) {
    await checkGmsReplies(page, input, send, log)
  } else {
    await checkMockReplies(page, input, send, log)
  }
  assert.equal(sends, liveGms ? 2 : 3)
  assert.equal(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth), true)
  assert.deepEqual(pageErrors, [])
  if (!liveGms) console.log('Chrome 모의 모델: 인증, 단일·연쇄 답변, 대화 순서, 로딩·중복 방지, 키보드, 모바일, 오류 표시 통과')
} finally {
  await browser.close()
}
