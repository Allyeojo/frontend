import assert from 'node:assert/strict'
import { chromium } from 'playwright-core'

// Run against a disposable server initialized with travel-fixtures.sql.
const baseURL = process.env.TEST_APP_URL || 'http://localhost:8080'
const origin = new URL(baseURL).origin
const browser = await chromium.launch({ channel: 'chrome', headless: true })
try {
  async function member(name) {
    const page = await browser.newPage({ baseURL })
    page.setDefaultTimeout(7000)
    await page.route('**/*', (route) =>
      new URL(route.request().url()).origin === origin ? route.continue() : route.abort(),
    )
    const data = { email: crypto.randomUUID() + '@example.test', name, password: 'testing123' }
    for (const path of ['/api/members', '/api/session']) {
      assert.equal((await page.request.post(path, { data })).status(), 200)
    }
    return page
  }
  const host = await member('방장'),
    guest = await member('동행인')
  await host.goto('/trips')
  await host.getByRole('button', { name: /새 여행방 만들기/ }).click()
  await host.getByLabel('출발일', { exact: true }).waitFor()
  assert.equal(await host.getByRole('dialog').locator('input[type=date]').count(), 2)
  await host.getByLabel('여행방 이름', { exact: true }).fill('당일 여행')
  await host.getByLabel('여행 지역').selectOption('1')
  await host.getByLabel('출발일', { exact: true }).fill('2027-01-02')
  await host.getByRole('dialog').getByRole('button', { name: '여행방 만들기' }).click()
  await host.locator('[aria-label="함께하는 사람 1명"]').waitFor()
  const room = await (
    await host.request.post('/api/rooms', {
      data: {
        name: '성수 산책',
        region: 'seongsu',
        startDate: '2027-01-02',
        endDate: '2027-01-02',
      },
    })
  ).json()
  const path = '/api/rooms/' + room.id
  await guest.goto('/trips')
  await guest.getByRole('button', { name: '초대 코드로 참여' }).click()
  await guest.getByLabel('초대 코드', { exact: true }).fill(' ' + room.invite.toUpperCase() + ' ')
  await guest.getByRole('button', { name: '여행방 참여' }).click()
  await guest.locator('[aria-label="함께하는 사람 2명"]').waitFor()
  // Supply a deterministic TourAPI search page. Candidate writes and room reads use Spring.
  await guest.route('**/api/tourism/places?**', async (route) => {
    const params = new URL(route.request().url()).searchParams
    assert.equal(params.get('region'), 'seongsu')
    assert.ok([null, '서울숲'].includes(params.get('keyword')))
    await route.fulfill({
      json: {
        places: [
          {
            id: 'forest',
            name: '서울숲',
            category: '관광지',
            reason: '서울 성동구',
            lat: 37.54,
            lng: 127.03,
          },
        ],
        hasNext: false,
      },
    })
  })
  await guest.getByRole('button', { name: '＋ 장소 제안', exact: true }).click()
  await guest.getByLabel('장소명').fill('서울숲')
  await guest.getByRole('button', { name: '검색', exact: true }).click()
  await guest.getByRole('button', { name: /서울숲.*선택/ }).click()
  await guest.locator('.submit-place button').click()
  await guest.getByRole('button', { name: '서울숲 투표하기', exact: true }).waitFor()
  for (const placeId of ['street', 'atelier'])
    assert.equal(
      (
        await guest.request.post(path + '/candidates', {
          data: { placeId },
        })
      ).status(),
      200,
    )
  await host.goto('/trips/' + room.id)
  await host.locator('.poll-list article').first().waitFor()
  const voteBox = await host.locator('.stage-card').first().boundingBox(),
    detailsBox = await host.locator('.stage-card.side').boundingBox()
  assert.ok(voteBox.x + voteBox.width <= detailsBox.x + 1)
  const board = host.locator('.poll-list')
  const ballot = (name, action = '투표하기') =>
    board.getByRole('button', { name: name + ' ' + action, exact: true })
  await ballot('서울숲').click()
  await ballot('성수 수제화거리').click()
  const choices = board.getByRole('button', { name: /내 선택.*취소/ })
  await choices.nth(1).waitFor()
  assert.match(await host.locator('.turnout').innerText(), /1\s*\/\s*2명 투표/)
  await ballot('서울숲', '내 선택 · 취소').click()
  await ballot('서울숲').waitFor()
  assert.equal(await choices.count(), 1)
  await choices.click()
  await host.getByRole('button', { name: '채팅 열기', exact: true }).click()
  await guest.getByRole('button', { name: '채팅 열기', exact: true }).click()
  await host.getByLabel('메시지', { exact: true }).fill('서울숲 입구에서 만나요.')
  await host.getByRole('button', { name: '보내기', exact: true }).click()
  await guest.getByRole('log').getByText('서울숲 입구에서 만나요.', { exact: true }).waitFor()
  await guest.getByLabel('메시지', { exact: true }).fill('좋아요!')
  await guest.getByLabel('메시지', { exact: true }).press('Enter')
  await host.getByRole('log').getByText('좋아요!', { exact: true }).waitFor()
  const other = await member('동행인 2'),
    last = await member('동행인 3')
  for (const page of [other, last])
    assert.equal(
      (await page.request.post('/api/rooms/join', { data: { code: room.invite } })).status(),
      200,
    )
  for (const [page, placeId] of [
    [host, 'forest'],
    [guest, 'forest'],
    [other, 'street'],
    [last, 'atelier'],
  ]) {
    assert.equal((await page.request.put(path + '/vote', { data: { placeId } })).status(), 200)
  }
  await host.getByRole('button', { name: '방 채팅 닫기', exact: true }).click()
  await host.getByRole('button', { name: '투표 마감하고 의논하기', exact: true }).click()
  const voteResults = host.locator('#room-stage-1')
  await voteResults.locator('.ranking li').filter({ hasText: '서울숲' }).getByText('2표').waitFor()
  assert.equal((await guest.request.put(path + '/vote', { data: { placeId: 'street' } })).status(), 409)
  await voteResults.getByLabel('방문할 장소 수').selectOption('2')
  await voteResults.getByRole('checkbox', { name: '성수 수제화거리 선택' }).check()
  await voteResults.getByRole('checkbox', { name: '서울숲 카페거리 선택' }).check()
  await host.setViewportSize({ width: 320, height: 740 })
  const confirmButton = host.locator('#room-stage-1').getByRole('button', { name: '최종 여행지 확정하기', exact: true })
  await confirmButton.press('Enter')
  const confirmation = host.getByRole('dialog', { name: '방문지를 확정할까요?' })
  await confirmation.waitFor()
  await host.keyboard.press('Escape')
  await confirmation.waitFor({ state: 'hidden' })
  assert.equal((await (await host.request.get(path)).json()).confirmedIds.length, 0)
  await confirmButton.press('Enter')
  await confirmation.getByRole('button', { name: '확정하기' }).press('Enter')
  await host.setViewportSize({ width: 1280, height: 800 })
  await host.getByLabel('활동 종료 시각').fill('10:30')
  const schedule = host.locator('section.schedule')
  await schedule.locator('.over').waitFor()
  await schedule
    .getByRole('button', { name: /아래로/ })
    .first()
    .click()
  await schedule.getByRole('button', { name: '시간표 저장하기' }).click()
  await schedule.getByText('여행방에 시간표를 저장했습니다.').waitFor()
  await guest.setViewportSize({ width: 390, height: 844 })
  await guest.reload()
  const shared = guest.locator('section.schedule')
  await shared.locator('.over').waitFor()
  assert.deepEqual(
    await shared.locator('.timeline .times').allTextContents(),
    await schedule.locator('.timeline .times').allTextContents(),
  )
  assert.equal(
    await shared.locator('.over').textContent(),
    await schedule.locator('.over').textContent(),
  )
  assert.deepEqual(
    await shared.locator('.stop h3').allTextContents(),
    await schedule.locator('.stop h3').allTextContents(),
  )
  assert.equal(
    await guest.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth),
    true,
  )
  const stamps = await shared
    .locator('.stamp')
    .evaluateAll((nodes) => nodes.map((node) => node.getBoundingClientRect().left))
  assert.ok(stamps.length >= 2 && stamps.every((x) => Math.abs(x - stamps[0]) < 1))
  assert.equal(await shared.getByRole('button', { name: '시간표 저장하기' }).count(), 0)
  await guest.getByRole('button', { name: /시간표 & 동선/ }).waitFor()
  await guest.goto('/trips')
  await guest
    .locator('.room-card')
    .filter({ hasText: '성수 산책' })
    .getByText('일정 완성')
    .waitFor()
  console.log(
    '여행방, 후보 즉시 등록, 복수 투표·취소, 단계 이동, 방 채팅, 마감·투표 순위 외 선택과 공유 시간표 통과',
  )
} finally {
  await browser.close()
}
