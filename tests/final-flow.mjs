import assert from 'node:assert/strict'
import { chromium } from 'playwright-core'
import { explanation } from './fixtures/final-provider.mjs'

const baseURL = process.env.TEST_APP_URL
assert.ok(
  baseURL,
  'Set TEST_APP_URL to a disposable Haru instance connected to final-provider.mjs.',
)
const origin = new URL(baseURL).origin
const browser = await chromium.launch({ channel: 'chrome', headless: true })
const errors = []
const password = 'testing123'

async function member(name) {
  const page = await browser.newPage({ baseURL })
  page.setDefaultTimeout(10000)
  page.on('pageerror', (error) => errors.push(error.message))
  await page.route('**/*', (route) =>
    new URL(route.request().url()).origin === origin
      ? route.continue()
      : route.fulfill({ status: 204 }),
  )
  const data = { name, email: crypto.randomUUID() + '@example.test', password }
  assert.equal((await page.request.post('/api/members', { data })).status(), 200)
  assert.equal((await page.request.post('/api/session', { data })).status(), 200)
  return { page, credentials: { email: data.email, password } }
}

try {
  const { page: host, credentials } = await member('방장')
  const { page: guest } = await member('동행인')

  await host.goto('/trips')
  await host.getByRole('button', { name: /새 여행방 만들기/ }).click()
  const create = host.getByRole('dialog')
  await create.getByLabel('여행방 이름').fill('경주 여행')
  await create.getByLabel('여행 지역').selectOption('gyeongju')
  await create.getByLabel('출발일', { exact: true }).fill('2027-01-02')
  await create.getByRole('button', { name: '여행방 만들기', exact: true }).click()
  await host.getByRole('heading', { name: '경주 여행', exact: true }).waitFor()
  const path = new URL(host.url()).pathname
  const api = '/api/rooms/' + path.split('/').at(-1)
  const room = await (await host.request.get(api)).json()

  await guest.goto('/trips')
  await guest.getByRole('button', { name: '초대 코드로 참여' }).click()
  const join = guest.getByRole('dialog')
  await join.getByLabel('초대 코드', { exact: true }).fill(room.invite)
  await join.getByRole('button', { name: '여행방 참여', exact: true }).click()
  await guest.getByRole('heading', { name: '경주 여행', exact: true }).waitFor()
  await guest.getByLabel('여행방 관리', { exact: true }).click()
  assert.equal(await guest.getByRole('button', { name: '여행방 수정', exact: true }).count(), 0)
  await guest.getByLabel('여행방 관리', { exact: true }).click()

  const roomRequestUrl = origin + api
  let temporaryFailures = 0
  const failTwice = (route) => {
    temporaryFailures++
    if (temporaryFailures === 1) {
      return route.fulfill({ status: 503, json: { message: '일시적인 조회 실패' } })
    }
    if (temporaryFailures === 2) return route.abort('failed')
    return route.continue()
  }
  await guest.route(roomRequestUrl, failTwice)
  await guest.reload()
  await guest.getByText('일시적인 조회 실패', { exact: true }).waitFor()
  await guest.evaluate(() => window.dispatchEvent(new Event('focus')))
  await guest.getByRole('heading', { name: '경주 여행', exact: true }).waitFor({ timeout: 15000 })
  assert.ok(temporaryFailures >= 3)
  await guest.unroute(roomRequestUrl, failTwice)

  await guest.getByRole('button', { name: '＋ 장소 제안', exact: true }).click()
  await guest.getByLabel('장소명', { exact: true }).fill('산책길')
  await guest.getByRole('button', { name: '검색', exact: true }).click()
  const proposed = guest.waitForResponse((response) =>
    new URL(response.url()).pathname === api + '/candidates' && response.request().method() === 'POST',
  )
  await guest.getByRole('button', { name: /감사 산책길.*선택/ }).click()
  await guest.locator('.submit-place button').click()
  const proposal = await proposed
  assert.equal(proposal.status(), 200, await proposal.text())
  const candidate = guest.locator('.poll-list article').filter({ hasText: '감사 산책길' })
  await candidate.getByRole('button', { name: '감사 산책길 투표하기', exact: true }).click()
  await candidate.getByText('1표', { exact: true }).waitFor()
  const placeId = (await (await host.request.get(api)).json()).candidates[0].placeId

  await host.getByLabel('여행방 관리', { exact: true }).click()
  await host.getByRole('button', { name: '여행방 수정', exact: true }).click()
  const edit = host.getByRole('dialog')
  assert.equal(await edit.getByLabel('여행방 이름').inputValue(), '경주 여행')
  assert.equal(await edit.getByLabel('출발일', { exact: true }).inputValue(), '2027-01-02')
  await edit.getByLabel('여행방 이름').fill('경주 수정 여행')
  await edit.getByLabel('도착일 (선택)', { exact: true }).fill('2027-01-03')
  await edit.getByRole('button', { name: '변경 사항 저장' }).click()
  await host.getByRole('heading', { name: '경주 수정 여행', exact: true }).waitFor()
  await guest.reload()
  await guest.getByRole('heading', { name: '경주 수정 여행', exact: true }).waitFor()
  assert.equal((await guest.request.put(api, { data: { name: '권한 없음' } })).status(), 403)
  assert.equal((await guest.request.delete(api)).status(), 403)
  assert.equal((await host.request.put(api + '/voting/close')).status(), 200)
  assert.equal((await host.request.put(api + '/confirmation', { data: { placeId } })).status(), 200)
  assert.equal(
    (
      await host.request.put(api + '/plan', { data: { name: '공유 산책', start: '10:00' } })
    ).status(),
    200,
  )
  await guest.reload()
  await guest.locator('section.schedule').getByRole('heading', { name: '감사 산책길' }).waitFor()

  await host.goto('/planner?region=gyeongju')
  await host.getByLabel('출발일', { exact: true }).fill('2027-01-02')
  await host.getByLabel('AI 요청 키워드').fill('여유로운 산책')
  await host.getByRole('button', { name: 'AI 코스 추천', exact: true }).click()
  const explanationToggle = host.locator('details.explanation summary')
  await explanationToggle.click()
  await host.getByText(explanation, { exact: true }).waitFor()
  await host.getByRole('button', { name: '편집 취소', exact: true }).click()
  await host.getByLabel('AI 요청 키워드').fill('공급자 오류 검증')
  await host.getByRole('button', { name: 'AI 코스 추천', exact: true }).click()
  await host.getByText(/사용 한도.*거리 기준 기본 코스/).waitFor()
  assert.equal(await explanationToggle.count(), 0)

  await host.goto(path)
  await host.getByLabel('여행방 관리', { exact: true }).click()
  await host.getByRole('button', { name: '여행방 삭제', exact: true }).click()
  await host.getByRole('dialog').getByRole('button', { name: '여행방 삭제 확인' }).click()
  await host.getByText('여행방을 삭제했어요.', { exact: true }).waitFor()
  assert.equal((await guest.request.get(api)).status(), 404)
  let missingRoomReads = 0
  const countMissingRoomReads = (route) => {
    missingRoomReads++
    return route.continue()
  }
  await guest.route(roomRequestUrl, countMissingRoomReads)
  await guest.reload()
  const missing = guest.getByText(/여행방을 찾을 수 없어요/)
  await missing.waitFor()
  const readsBeforeFocus = missingRoomReads
  await guest.evaluate(() => window.dispatchEvent(new Event('focus')))
  await guest.waitForTimeout(5100)
  assert.equal(missingRoomReads, readsBeforeFocus)
  const retry = guest.waitForResponse((response) => response.url() === roomRequestUrl)
  await guest.getByRole('button', { name: '다시 불러오기', exact: true }).click()
  assert.equal((await retry).status(), 404)
  await guest.unroute(roomRequestUrl, countMissingRoomReads)
  for (const [status, target] of [
    [401, '/login-required'],
    [403, '/forbidden'],
  ]) {
    let blockedReads = 0
    const blockAccess = (route) => {
      blockedReads++
      return route.fulfill({ status, json: { message: '여행방 조회 권한 없음' } })
    }
    await guest.route(roomRequestUrl, blockAccess)
    await guest.goto(path)
    await guest.waitForURL((url) => url.pathname === target)
    await guest.evaluate(() => window.dispatchEvent(new Event('focus')))
    assert.equal(blockedReads, 1)
    await guest.unroute(roomRequestUrl, blockAccess)
  }

  const handoffResponse = await host.request.post('/api/rooms', {
    data: {
      name: '시간표 승계',
      region: 'gyeongju',
      startDate: '2027-01-02',
      endDate: '2027-01-03',
    },
  })
  assert.equal(handoffResponse.status(), 200)
  const handoff = await handoffResponse.json()
  const handoffApi = '/api/rooms/' + handoff.id
  assert.equal(
    (await guest.request.post('/api/rooms/join', { data: { code: handoff.invite } })).status(),
    200,
  )
  const { places } = await (await host.request.get('/api/tourism/places?region=gyeongju')).json()
  const [first, second] = places.slice(0, 2).reverse()
  const visitIds = [first.id, second.id]
  assert.equal(
    (
      await host.request.post(handoffApi + '/candidates', { data: { placeIds: visitIds } })
    ).status(),
    200,
  )
  for (const [memberPage, placeId] of [
    [host, first.id],
    [guest, second.id],
  ]) {
    assert.equal(
      (await memberPage.request.put(handoffApi + '/vote', { data: { placeId } })).status(),
      200,
    )
  }
  await host.goto('/trips/' + handoff.id)
  await host.getByRole('button', { name: '투표 마감하고 의논하기', exact: true }).click()
  const confirmationStage = host.locator('#room-stage-1')
  await confirmationStage.getByLabel('방문할 장소 수').selectOption('2')
  await confirmationStage.getByRole('checkbox', { name: first.name + ' 선택' }).check()
  await confirmationStage.getByRole('checkbox', { name: second.name + ' 선택' }).check()
  await confirmationStage.getByRole('button', { name: '최종 여행지 확정하기', exact: true }).click()
  await host.getByRole('dialog', { name: '방문지를 확정할까요?' })
    .getByRole('button', { name: '확정하기', exact: true }).click()
  await host.locator('section.schedule').getByRole('button', { name: '시간표 저장하기' }).waitFor()
  const savedResponse = await host.request.put(handoffApi + '/plan', {
    data: {
      name: '이어받을 여행 시간표',
      start: '08:30',
      end: '16:00',
      ids: visitIds,
      origin: second.id,
      destination: first.id,
      stays: { [first.id]: 75, [second.id]: 43 },
      visitDates: { [first.id]: '2027-01-02', [second.id]: '2027-01-03' },
      notes: { [first.id]: '입장권 확인' },
    },
  })
  assert.equal(savedResponse.status(), 200)
  const savedPlan = await savedResponse.json()
  await guest.goto('/trips/' + handoff.id)
  const schedule = guest.locator('section.schedule')
  await schedule.getByRole('heading', { name: savedPlan.name }).waitFor()
  let navigations = 0
  guest.on('framenavigated', (frame) => {
    if (frame === guest.mainFrame()) navigations++
  })
  let releaseReads
  const reads = new Promise((resolve) => {
    releaseReads = resolve
  })
  await guest.route('**' + handoffApi + '/plan', async (route) => {
    if (route.request().method() === 'GET') await reads
    await route.continue().catch((error) => {
      // The role-change request aborts any older reader request.
      if (route.request().failure() === null) throw error
    })
  })

  await host.goto('/account')
  host.once('dialog', (dialog) => dialog.accept())
  await host.getByRole('button', { name: '회원 탈퇴', exact: true }).click()
  await host.getByText('회원 탈퇴가 완료됐어요.', { exact: true }).waitFor()
  assert.equal((await host.request.get('/api/members/me')).status(), 401)
  assert.equal((await host.request.post('/api/session', { data: credentials })).status(), 401)

  const save = schedule.getByRole('button', { name: '시간표 저장하기' })
  await guest.locator('.head-line .role').filter({ hasText: '방장' }).waitFor()
  await schedule.getByText('저장된 시간표를 불러오는 중…').waitFor()
  assert.equal(await save.count(), 0)
  releaseReads()
  await save.waitFor()
  assert.equal(navigations, 0)
  for (const [label, value] of [
    ['일정 이름', savedPlan.name],
    ['시작 시각', '08:30'],
    ['활동 종료 시각', '16:00'],
    [/^출발지/, second.id],
    [/^도착지/, first.id],
  ])
    assert.equal(await schedule.getByLabel(label, { exact: true }).inputValue(), value)
  assert.deepEqual(await schedule.locator('.timeline h3').allTextContents(), [
    first.name,
    second.name,
  ])
  for (const [index, stay, date] of [
    [0, '75', '2027-01-02'],
    [1, '43', '2027-01-03'],
  ]) {
    assert.equal(await schedule.getByLabel('체류 시간(분)').nth(index).inputValue(), stay)
    assert.equal(await schedule.getByLabel('방문일').nth(index).inputValue(), date)
  }
  const saveResult = () =>
    guest.waitForResponse(
      (response) =>
        new URL(response.url()).pathname === handoffApi + '/plan' &&
        response.request().method() === 'PUT',
    )
  const preserved = saveResult()
  await save.click()
  const versionedPlan = { ...savedPlan, version: savedPlan.version + 1 }
  assert.deepEqual(await (await preserved).json(), versionedPlan)
  assert.deepEqual((await (await guest.request.get(handoffApi + '/plan')).json()).plan, versionedPlan)
  await schedule.getByLabel('일정 이름').fill('새 방장이 수정한 시간표')
  const edited = saveResult()
  await save.click()
  assert.equal((await edited).status(), 200)
  assert.deepEqual((await (await guest.request.get(handoffApi + '/plan')).json()).plan, {
    ...versionedPlan,
    version: versionedPlan.version + 1,
    name: '새 방장이 수정한 시간표',
  })
  const { page: companion } = await member('승계 후 동행인')
  assert.equal(
    (await companion.request.post('/api/rooms/join', { data: { code: handoff.invite } })).status(),
    200,
  )
  await companion.goto('/trips/' + handoff.id)
  const shared = companion.locator('section.schedule')
  await shared.getByRole('heading', { name: '새 방장이 수정한 시간표' }).waitFor()
  assert.deepEqual(await shared.locator('.timeline h3').allTextContents(), [first.name, second.name])
  assert.equal(await shared.getByRole('button', { name: '시간표 저장하기' }).count(), 0)

  assert.deepEqual(errors, [])
  console.log('여행방 생성·참여·투표, AI 대체, 방문지 확정 → 방장 승계 → 저장 → 동행인 조회 통과')
} finally {
  await browser.close()
}
