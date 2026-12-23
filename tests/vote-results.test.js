import { test } from 'node:test'
import assert from 'node:assert/strict'
import { readFile } from 'node:fs/promises'
import { parse, compileScript } from '@vue/compiler-sfc'
import { createRenderer, nextTick } from 'vue'

// Compile and exercise the actual SFCs with a small in-memory Vue renderer. No
// browser or backend is needed to test selection state and confirmation payloads.
const moduleUrl = (source) =>
  'data:text/javascript;base64,' + Buffer.from(source).toString('base64')
const vueModule = import.meta.resolve('vue')
const iconModule = moduleUrl('export default { render() { return null } }')
const apiModule = moduleUrl(
  'export const travelApi = { request: (...args) => globalThis.__voteResultRequest(...args) }',
)
const chatApiModule = moduleUrl(
  'export const tripsApi = { messages: (...args) => globalThis.__resultChatApi.messages(...args), sendMessage: (...args) => globalThis.__resultChatApi.sendMessage(...args) }',
)

async function compileComponent(file, replacements, runtime = vueModule) {
  const source = await readFile(new URL('../src/components/trip/' + file, import.meta.url), 'utf8')
  const { descriptor } = parse(source, { filename: file })
  let { content } = compileScript(descriptor, { id: file, inlineTemplate: true })
  for (const [from, to] of [['vue', runtime], ...replacements]) {
    content = content.replaceAll(JSON.stringify(from), JSON.stringify(to))
    content = content.replaceAll("'" + from + "'", JSON.stringify(to))
  }
  return moduleUrl(content)
}

const thumbnailModule = await compileComponent('PlaceThumbnail.vue', [
  ['../explore/TravelIcon.vue', iconModule],
])
const rowModule = await compileComponent('VoteResultRow.vue', [
  ['./PlaceThumbnail.vue', thumbnailModule],
])
const resultModule = await compileComponent('VisitConfirmation.vue', [
  ['@/services/travelApi', apiModule],
  ['./VoteResultRow.vue', rowModule],
])
const { default: Results } = await import(resultModule)
const buttonModule = await compileComponent('../common/BaseButton.vue', [])
const chatModule = await compileComponent('RoomChat.vue', [
  ['@/components/common/BaseButton.vue', buttonModule],
  ['@/api/trips', chatApiModule],
])
const { default: Chat } = await import(chatModule)
// Motion requires browser layout; render the actual TransitionGroup slots without
// physical animations in this non-DOM renderer.
const motionlessVue = moduleUrl(
  `export * from ${JSON.stringify(vueModule)}; import { h } from ${JSON.stringify(vueModule)}; export const TransitionGroup = { props: ['tag', 'name', 'appear'], setup(props, { slots }) { return () => h(props.tag || 'div', slots.default?.()) } }`,
)
const { default: Schedule } = await import(
  await compileComponent(
    'RoomSchedule.vue',
    [
      ['@/services/travelApi', apiModule],
      ['./PlaceThumbnail.vue', thumbnailModule],
    ],
    motionlessVue,
  )
)

const { default: Brochure } = await import(
  await compileComponent('RoomFinalPlanner.vue', [
    ['./DayLeaflet.vue', await compileComponent('DayLeaflet.vue', [])],
    ['@/services/travelApi', apiModule],
    ['@/config/places', import.meta.resolve('../src/config/places.js')],
  ])
)

// The text v-model directive uses native event and focus methods.
const node = (type, text = '') => ({
  type,
  text,
  props: {},
  style: {},
  children: [],
  parent: null,
  value: '',
  scrollHeight: 0,
  scrollTop: 0,
  clientHeight: 0,
  addEventListener() {},
  getRootNode() {
    return {}
  },
  focus() {},
  showModal() {},
  close() {},
})
function remove(child) {
  if (!child.parent) return
  const siblings = child.parent.children
  const index = siblings.indexOf(child)
  if (index >= 0) siblings.splice(index, 1)
  child.parent = null
}
const renderer = createRenderer({
  insertStaticContent(html, parent, anchor) {
    const child = node('#static', html)
    const index = anchor ? parent.children.indexOf(anchor) : -1
    parent.children.splice(index < 0 ? parent.children.length : index, 0, child)
    child.parent = parent
    return [child, child]
  },
  createElement: (tag) => node(tag),
  createText: (text) => node('#text', text),
  createComment: (text) => node('#comment', text),
  setText: (el, text) => {
    el.text = text
  },
  setElementText: (el, text) => {
    el.text = text
    el.children = []
  },
  parentNode: (el) => el?.parent,
  nextSibling: (el) => el.parent?.children[el.parent.children.indexOf(el) + 1] || null,
  patchProp: (el, key, _old, value) => {
    el.props[key] = value
  },
  insert(child, parent, anchor = null) {
    remove(child)
    const index = anchor ? parent.children.indexOf(anchor) : -1
    parent.children.splice(index < 0 ? parent.children.length : index, 0, child)
    child.parent = parent
  },
  remove,
})
const findAll = (root, predicate) => [
  ...(predicate(root) ? [root] : []),
  ...root.children.flatMap((child) => findAll(child, predicate)),
]
const byClass = (root, name) =>
  findAll(
    root,
    (item) => typeof item.props.class === 'string' && item.props.class.split(/\s+/).includes(name),
  )
const text = (root) =>
  (root.type === '#comment' ? '' : root.text) + root.children.map(text).join('')

const room = {
  id: 'room-1',
  host: 'me',
  confirmedIds: [],
  candidates: [
    { placeId: 'park', votes: 2 },
    { placeId: 'museum', votes: 4 },
    { placeId: 'cafe', votes: 0 },
  ],
  places: [
    { id: 'park', name: '서울숲', category: '관광지' },
    {
      id: 'museum',
      name: '박물관',
      category: '문화시설',
      image: 'https://example.test/museum.jpg',
    },
    { id: 'cafe', name: '카페', category: '음식점' },
  ],
}
function mount(value, onConfirmed) {
  const root = node('root')
  const app = renderer.createApp(Results, { room: value, onConfirmed })
  app.mount(root)
  return { root, app }
}

test('adoption results have no empty summary, sort by votes, collapse unvoted and update selection', async () => {
  const calls = []
  let confirmed = false
  globalThis.__voteResultRequest = async (...args) => {
    calls.push(args)
  }
  const { root, app } = mount(room, () => {
    confirmed = true
  })
  try {
    const count = () => text(byClass(root, 'selection-count')[0])
    const action = () => byClass(root, 'confirm-action')[0]
    const rows = () => byClass(root, 'result-row')
    assert.equal(count().trim(), '0곳 선택')
    assert.equal(action().props.disabled, true)
    assert.equal(byClass(root, 'chosen-list').length, 0)
    assert.equal(text(root).includes('투표 용지'), false)
    assert.match(text(rows()[0]), /박물관/)
    assert.match(text(rows()[1]), /서울숲/)
    assert.equal(byClass(rows()[0], 'is-first').length, 1)
    assert.match(text(byClass(rows()[0], 'result-meta-line')[0]), /문화시설 · 4표/)
    assert.equal(byClass(rows()[0], 'category-identity').length, 0)
    assert.equal(byClass(rows()[1], 'category-identity').length, 1)
    const photo = findAll(rows()[0], (item) => item.type === 'img')[0]
    assert.equal(photo.props.src, 'https://example.test/museum.jpg')
    photo.props.onError()
    await nextTick()
    assert.equal(byClass(rows()[0], 'category-identity').length, 1)
    assert.equal(findAll(rows()[0], (item) => item.type === 'img').length, 0)
    const details = byClass(root, 'unvoted-results')[0]
    assert.equal(details.type, 'details')
    assert.equal(Boolean(details.props.open), false)

    const boxes = () =>
      findAll(root, (item) => item.type === 'input' && item.props.type === 'checkbox')
    boxes()[0].props.onChange({ target: { checked: true } })
    await nextTick()
    assert.equal(count().trim(), '1곳 선택')
    assert.equal(action().props.disabled, false)
    assert.equal(byClass(rows()[0], 'is-selected').length, 1)
    assert.equal(text(byClass(rows()[0], 'selection-pill')[0]), '선택됨 ✓')
    assert.equal(byClass(root, 'has-selection').length, 1)
    assert.match(text(byClass(root, 'selection-total')[0]), /1곳/)
    boxes()[2].props.onChange({ target: { checked: true } })
    await nextTick()
    assert.equal(count().trim(), '2곳 선택')
    assert.match(text(byClass(root, 'hidden-count')[0]), /1곳 선택/)
    boxes()[0].props.onChange({ target: { checked: false } })
    await nextTick()
    assert.equal(count().trim(), '1곳 선택')
    await action().props.onClick()
    await nextTick()
    assert.deepEqual(calls, [['/rooms/room-1/confirmation', 'PUT', { placeIds: ['cafe'] }]])
    assert.equal(confirmed, true)
  } finally {
    app.unmount()
    delete globalThis.__voteResultRequest
  }
})

test('guests waiting for adoption and confirmed rooms expose read-only results', () => {
  for (const [value, expected] of [
    [{ ...room, host: 'other' }, '확정 대기'],
    [{ ...room, confirmedIds: ['museum'] }, '1곳 확정'],
  ]) {
    const { root, app } = mount(value)
    try {
      assert.equal(text(byClass(root, 'selection-count')[0]).trim(), expected)
      assert.equal(findAll(root, (item) => item.type === 'input').length, 0)
      assert.equal(byClass(root, 'selection-bar').length, 0)
      if (value.confirmedIds.length) assert.match(text(root), /채택 완료/)
    } finally {
      app.unmount()
    }
  }
})

test('compact chat sends with Enter and ignores composition', async () => {
  const messageCalls = []
  const sent = []
  const globals = {
    window: { addEventListener() {}, removeEventListener() {} },
    document: { hidden: false },
    Document: class {},
    ShadowRoot: class {},
    __resultChatApi: {
      async messages() {
        return messageCalls.slice()
      },
      async sendMessage(_roomId, message) {
        sent.push(message.body)
        messageCalls.push({
          id: 'message-1',
          senderId: 'host',
          sentAt: '2027-01-01T00:00:00Z',
          body: message.body,
        })
      },
    },
  }
  const previous = new Map(
    Object.keys(globals).map((key) => [key, Object.getOwnPropertyDescriptor(globalThis, key)]),
  )
  for (const [key, value] of Object.entries(globals)) {
    Object.defineProperty(globalThis, key, { value, configurable: true, writable: true })
  }
  const root = node('root')
  const app = renderer.createApp(Chat, { room: { id: 'room-1', userId: 'host' }, compact: true })
  try {
    app.mount(root)
    await new Promise(setImmediate)
    const input = findAll(root, (item) => item.type === 'textarea')[0]
    assert.equal(input.props.rows, 1)
    assert.equal(byClass(root, 'quick-prompts').length, 0)
    assert.equal(byClass(root, 'history-empty').length, 1)
    input.props['onUpdate:modelValue']('한글 입력')
    await nextTick()
    let prevented = 0
    await input.props.onKeydown({
      shiftKey: false,
      isComposing: true,
      nativeEvent: { isComposing: true },
      keyCode: 229,
      preventDefault() {
        prevented++
      },
    })
    assert.equal(prevented, 0)
    assert.deepEqual(sent, [])
    await input.props.onKeydown({
      shiftKey: false,
      isComposing: false,
      nativeEvent: { isComposing: false },
      key: 'Enter',
      keyCode: 13,
      preventDefault() {
        prevented++
      },
    })
    await new Promise(setImmediate)
    await nextTick()
    assert.equal(prevented, 1)
    assert.deepEqual(sent, ['한글 입력'])
    assert.equal(input.value, '')
    assert.equal(byClass(root, 'history-empty').length, 0)
  } finally {
    app.unmount()
    for (const [key, descriptor] of previous) {
      if (descriptor) Object.defineProperty(globalThis, key, descriptor)
      else delete globalThis[key]
    }
  }
})

test('schedule keeps editing controls collapsed, displays the computed route, and preserves share/save requests', async () => {
  const calls = []
  const scheduledRoom = {
    ...room,
    confirmedIds: ['museum', 'park'],
    name: '서울 여행',
    dates: { startDate: '2027-01-01', endDate: '2027-01-02' },
  }
  const makePlan = (input) => {
    const firstStay = input.stays?.museum || 60
    const clock = (minute) =>
      `${String(Math.floor(minute / 60)).padStart(2, '0')}:${String(minute % 60).padStart(2, '0')}`
    return {
      ...input,
      ids: input.ids || scheduledRoom.confirmedIds,
      timetable: [
        {
          placeId: 'museum',
          date: '2027-01-01',
          arrival: '10:00',
          departure: clock(600 + firstStay),
          stay: firstStay,
          travelMinutes: 0,
        },
        {
          placeId: 'park',
          date: '2027-01-01',
          arrival: clock(605 + firstStay),
          departure: clock(665 + firstStay),
          stay: 60,
          travelMinutes: 5,
        },
      ],
      finalTravelMinutes: 0,
      finish: clock(665 + firstStay),
      overMinutes: 0,
    }
  }
  const globals = {
    window: { addEventListener() {}, removeEventListener() {} },
    document: { hidden: false },
    Document: class {},
    ShadowRoot: class {},
    __voteResultRequest: async (path, method, input) => {
      calls.push({ path, method, input: input && JSON.parse(JSON.stringify(input)) })
      if (method === 'GET') return { plan: null }
      return makePlan(input)
    },
  }
  const previous = new Map(
    Object.keys(globals).map((key) => [key, Object.getOwnPropertyDescriptor(globalThis, key)]),
  )
  for (const [key, value] of Object.entries(globals))
    Object.defineProperty(globalThis, key, { value, configurable: true, writable: true })
  const root = node('root')
  const events = []
  const app = renderer.createApp(Schedule, {
    room: scheduledRoom,
    places: room.places,
    onSaved: () => events.push('saved'),
    onDraftShared: () => events.push('shared'),
  })
  const settle = () => new Promise(setImmediate)
  try {
    app.mount(root)
    await settle()
    const one = (name) => byClass(root, name)[0]
    // Keep the left controls and the right action separated in the same toolbar.
    assert.equal(one('mode-switch').parent, one('ai-options'))
    assert.equal(one('option-toggle').parent, one('ai-options'))
    assert.equal(one('ai-options').parent, one('ai-bar'))
    assert.equal(one('generate').parent, one('ai-bar'))
    const saveButtons = findAll(one('save-buttons'), (item) => item.type === 'button')
    assert.equal(saveButtons.length, 2)
    assert.equal(saveButtons[0].parent, saveButtons[1].parent)
    assert.equal(one('save-buttons').parent, one('save-hint').parent)
    assert.match(text(one('summary-strip')), /2곳.*125분.*10:00~12:05/)
    assert.match(text(one('travel-leg')), /도보 5분/)
    assert.equal(one('preference').style.display, 'none')
    assert.equal(Boolean(one('schedule-settings').props.open), false)
    assert.match(text(one('schedule-settings').children[0]), /10:00~20:00 · 출발\/도착 미지정/)
    assert.equal(
      byClass(root, 'stop-edits').every((el) => el.style.display === 'none'),
      true,
    )
    one('option-toggle').props.onClick()
    await nextTick()
    assert.notEqual(one('preference').style.display, 'none')
    const textarea = findAll(root, (item) => item.type === 'textarea')[0]
    textarea.props['onUpdate:modelValue']('가까운 곳부터')
    await settle()
    const buttons = findAll(one('mode-switch'), (item) => item.type === 'button')
    buttons[1].props.onClick()
    await settle()
    assert.equal(buttons[1].props['aria-pressed'], true)
    await one('generate').props.onClick()
    await settle()
    const ai = calls.find((call) => call.path.endsWith('/ai-route'))
    assert.equal(ai.input.preference, '가까운 곳부터')
    assert.equal(ai.input.includeRecommendations, true)
    one('edit-toggle').props.onClick()
    await nextTick()
    assert.notEqual(one('stop-edits').style.display, 'none')
    assert.equal(byClass(root, 'stop-edits')[1].style.display, 'none')
    const stay = findAll(one('stop-edits'), (item) => item.props.type === 'number')[0]
    stay.props['onUpdate:modelValue'](45)
    await settle()
    assert.match(text(one('summary-strip')), /110분.*11:50/)
    await one('share-draft').props.onClick()
    await settle()
    const share = calls.find((call) => call.path.endsWith('/draft'))
    assert.equal(share.input.stays.museum, 45)
    assert.deepEqual(share.input.ids, scheduledRoom.confirmedIds)
    const form = findAll(root, (item) => item.type === 'form')[0]
    await form.props.onSubmit({ preventDefault() {} })
    await settle()
    assert.equal(calls.at(-1).path, '/rooms/room-1/plan')
    assert.deepEqual(events, ['shared', 'saved'])
  } finally {
    app.unmount()
    for (const [key, descriptor] of previous) {
      if (descriptor) Object.defineProperty(globalThis, key, descriptor)
      else delete globalThis[key]
    }
  }
})

test('chat groups same-minute messages and inserts date separators', async () => {
  const globals = {
    window: { addEventListener() {}, removeEventListener() {} },
    document: { hidden: false },
    Document: class {},
    ShadowRoot: class {},
    __resultChatApi: {
      async messages() {
        return [
          {
            id: 'm1',
            senderId: 'guest',
            sender: '동행인',
            sentAt: '2027-01-01T01:00:00Z',
            body: '첫 메시지',
          },
          {
            id: 'm2',
            senderId: 'guest',
            sender: '동행인',
            sentAt: '2027-01-01T01:00:30Z',
            body: '같은 분 메시지',
          },
          {
            id: 'm3',
            senderId: 'host',
            sender: '방장',
            sentAt: '2027-01-01T01:01:00Z',
            body: '내 메시지',
          },
          {
            id: 'm4',
            senderId: 'guest',
            sender: '동행인',
            sentAt: '2027-01-02T01:00:00Z',
            body: '다음 날',
          },
        ]
      },
      async sendMessage() {
        assert.fail('A prompt must not send a message')
      },
    },
  }
  const previous = new Map(
    Object.keys(globals).map((key) => [key, Object.getOwnPropertyDescriptor(globalThis, key)]),
  )
  for (const [key, value] of Object.entries(globals))
    Object.defineProperty(globalThis, key, { value, configurable: true, writable: true })
  const root = node('root')
  const app = renderer.createApp(Chat, {
    room: { id: 'room-1', userId: 'host' },
    compact: true,
    context: 'schedule',
  })
  try {
    app.mount(root)
    await new Promise(setImmediate)
    const panel = byClass(root, 'schedule-chat')[0]
    const history = byClass(root, 'history')[0]
    const composer = byClass(root, 'composer')[0]
    assert.equal(panel.children[0].type, 'header')
    assert.equal(history.parent, panel)
    assert.equal(composer.parent, panel)
    assert.equal(byClass(root, 'schedule-prompts').length, 0)
    assert.equal(byClass(root, 'history-empty').length, 0)
    assert.equal(byClass(root, 'date-divider').length, 2)
    assert.equal(byClass(root, 'message').length, 4)
    assert.equal(byClass(root, 'profile').length, 2)
    assert.equal(byClass(root, 'grouped').length, 1)
    assert.equal(byClass(root, 'mine').length, 1)
  } finally {
    app.unmount()
    for (const [key, descriptor] of previous) {
      if (descriptor) Object.defineProperty(globalThis, key, descriptor)
      else delete globalThis[key]
    }
  }
})

test('final brochure follows the saved day-by-day route, uses real photos and preserves notes and print', async () => {
  const places = [
    { id: 'station', name: '서울역', category: '관광지' },
    {
      id: 'museum',
      name: '박물관',
      category: '문화시설',
      image: 'https://example.test/museum.jpg',
      reason: '전시 관람',
    },
    { id: 'park', name: '서울숲', category: '관광지', image: '/images/donggung.jpg' },
    { id: 'lunch', name: '점심 식당', category: '음식점' },
    { id: 'cafe', name: '카페', category: '음식점', image: 'javascript:bad' },
  ]
  const plannerRoom = {
    ...room,
    name: '서울 여행',
    travelDate: '2027. 1. 1.~1. 3.',
    areaCode: '1',
    memberCount: 3,
    myRole: 'OWNER',
    places,
    confirmedIds: ['museum', 'park', 'cafe'],
  }
  const finalPlan = {
    name: '우리의 서울 여행',
    finalized: true,
    startDate: '2027-01-01',
    endDate: '2027-01-03',
    start: '10:00',
    end: '20:00',
    origin: 'station',
    destination: 'station',
    ids: ['museum', 'park', 'lunch', 'cafe'],
    places,
    timetable: [
      {
        placeId: 'museum',
        date: '2027-01-01',
        arrival: '10:10',
        departure: '11:10',
        stay: 60,
        travelMinutes: 10,
      },
      {
        placeId: 'park',
        date: '2027-01-01',
        arrival: '11:15',
        departure: '12:15',
        stay: 60,
        travelMinutes: 5,
      },
      {
        placeId: 'lunch',
        date: '2027-01-01',
        arrival: '12:25',
        departure: '13:15',
        stay: 50,
        travelMinutes: 10,
      },
      {
        placeId: 'cafe',
        date: '2027-01-03',
        arrival: '10:00',
        departure: '11:00',
        stay: 60,
        travelMinutes: 0,
      },
    ],
    finalTravelMinutes: 12,
    finish: '11:12',
    overMinutes: 0,
    estimate: '도보 추정',
    notes: { museum: '입장 예약 확인' },
    explanation: '가까운 순서로 방문',
  }
  let printed = 0
  let edited = 0
  const globals = {
    window: {
      print() {
        printed++
      },
    },
    document: { hidden: false },
    __voteResultRequest: async (path, method) => {
      assert.equal(path, '/rooms/room-1/plan')
      assert.equal(method, 'GET')
      return { plan: finalPlan }
    },
  }
  const previous = new Map(
    Object.keys(globals).map((key) => [key, Object.getOwnPropertyDescriptor(globalThis, key)]),
  )
  for (const [key, value] of Object.entries(globals))
    Object.defineProperty(globalThis, key, { value, configurable: true, writable: true })
  const root = node('root')
  const app = renderer.createApp(Brochure, { room: plannerRoom, onEdit: () => edited++ })
  try {
    app.mount(root)
    await new Promise(setImmediate)
    const active = () => byClass(root, 'active-day')[0]
    const tabs = findAll(byClass(root, 'day-tabs')[0], (item) => item.type === 'button')
    assert.equal(tabs.length, 3)
    assert.equal(byClass(root, 'day-sheet').length, 3)
    assert.match(text(byClass(active(), 'cover-facts')[0]), /10:00 – 13:15.*3곳.*AI 추가 1곳.*25분/)
    const stories = () => byClass(active(), 'journey-stop')
    assert.deepEqual(
      stories().map((row) => text(findAll(row, (item) => item.type === 'h3')[0])),
      ['박물관', '서울숲', '점심 식당'],
    )
    assert.equal(byClass(stories()[1], 'photo-right').length, 1)
    assert.equal(byClass(stories()[2], 'no-photo').length, 1)
    assert.match(text(stories()[2]), /12:25.*13:15.*체류 50분.*AI 추천 추가/)
    assert.match(text(stories()[0]), /입장 예약 확인/)
    assert.match(text(byClass(active(), 'start-terminal')[0]), /10:00.*출발 · 서울역/)
    assert.deepEqual(byClass(active(), 'route-transfer').map(text), [
      '↓ 예상 도보 10분',
      '↓ 예상 도보 5분',
      '↓ 예상 도보 10분',
    ])
    const images = findAll(active(), (item) => item.type === 'img')
    assert.ok(images.some((img) => img.props.src === '/images/donggung.jpg'))
    const museum = images.find((img) => img.props.src === 'https://example.test/museum.jpg')
    museum.props.onError({ target: { getAttribute: () => 'https://example.test/museum.jpg' } })
    await nextTick()
    assert.equal(byClass(stories()[0], 'no-photo').length, 1)
    assert.equal(findAll(active(), (item) => item.type === 'img').length, 2)
    tabs[1].props.onClick()
    await nextTick()
    assert.match(text(active()), /자유 일정/)
    assert.equal(stories().length, 0)
    tabs[2].props.onClick()
    await nextTick()
    assert.match(text(byClass(active(), 'cover-facts')[0]), /10:00 – 11:12.*12분/)
    assert.match(text(byClass(active(), 'end-terminal')[0]), /11:12.*도착 · 서울역/)
    assert.equal(findAll(active(), (item) => item.type === 'img').length, 0)
    await byClass(root, 'mini')[0].props.onClick()
    await nextTick()
    assert.equal(byClass(root, 'overview').length, 1)
    assert.equal(byClass(root, 'page-bar').length, 0)
    const edit = findAll(
      root,
      (item) => item.type === 'button' && text(item).trim() === '일정 수정',
    )[0]
    edit.props.onClick()
    assert.equal(edited, 1)
    await byClass(root, 'print-button')[0].props.onClick()
    assert.equal(printed, 1)
  } finally {
    app.unmount()
    for (const [key, descriptor] of previous) {
      if (descriptor) Object.defineProperty(globalThis, key, descriptor)
      else delete globalThis[key]
    }
  }
})
