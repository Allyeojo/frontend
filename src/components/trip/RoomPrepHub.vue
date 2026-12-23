<template>
  <section class="prep-hub" aria-labelledby="prep-title">
    <header class="prep-hero">
      <div class="hero-copy">
        <p>{{ daysUntilLabel }}</p>
        <h2 id="prep-title">여행 준비실</h2>
        <span>{{ tripDateLabel }} · {{ regionName }}</span>
      </div>
      <div
        class="readiness"
        role="progressbar"
        aria-label="여행 준비 진행률"
        :aria-valuenow="prepScore"
        :style="{ '--score': prepScore }"
      >
        <strong>{{ prepScore }}%</strong>
      </div>
    </header>

    <nav class="prep-tabs" aria-label="여행 준비 메뉴">
      <button
        v-for="tab in tabs"
        :key="tab.id"
        type="button"
        :aria-current="activeTab === tab.id ? 'page' : undefined"
        @click="activeTab = tab.id"
      >
        {{ tab.label }}
      </button>
    </nav>

    <p v-if="loadError" class="state-error" role="alert">
      {{ loadError }} <button type="button" @click="load">다시 불러오기</button>
    </p>
    <p v-if="saveError" class="state-error" role="alert">
      {{ saveError }} <button @click="save">다시 저장</button>
    </p>
    <p v-if="saving" class="state-note" role="status">준비 정보를 저장하고 있어요…</p>

    <p v-if="loading">준비 정보를 불러오는 중…</p>
    <template v-else-if="!loadError">
      <div
        v-if="activeTab === 'overview' || activeTab === 'checklist'"
        :class="activeTab === 'overview' ? 'overview-grid' : 'single'"
      >
        <section v-if="activeTab === 'overview'" class="pulse-card" aria-labelledby="pulse-title">
          <div class="pulse-heading">
            <div>
              <p>Travel Pulse</p>
              <h3 id="pulse-title">여행 컨디션</h3>
            </div>
            <span v-if="forecastDay" class="pulse-score" :class="pulseState.class">{{
              pulseState.label
            }}</span>
          </div>
          <div v-if="weatherLoading" class="loading-line">날씨와 미세먼지를 확인하는 중이에요…</div>
          <div v-else-if="weatherError" class="weather-error">
            {{ weatherError }}
            <button type="button" @click="loadWeather">다시 확인</button>
          </div>
          <div v-else-if="forecastDay" class="condition-row">
            <small>{{ forecastDay.date }} 예보 · {{ confirmedPlace?.name }}</small>
            <div class="condition-badges">
              <span class="condition-badge">
                <svg viewBox="0 0 24 24" aria-hidden="true">
                  <path d="M5 17h13a4 4 0 0 0 0-8 6 6 0 0 0-11-1 4.5 4.5 0 0 0-2 9z" />
                </svg>
                <span>{{ weatherCodeLabel(forecastDay.weatherCode) }}</span>
                <strong>{{ forecastDay.min }}° / {{ forecastDay.max }}°</strong>
              </span>
              <span class="condition-badge">
                <svg viewBox="0 0 24 24" aria-hidden="true">
                  <path d="M12 2s6 7 6 12a6 6 0 0 1-12 0c0-5 6-12 6-12z" />
                </svg>
                <span>강수확률</span><strong>{{ forecastDay.rainProbability }}%</strong>
              </span>
              <span class="condition-badge">
                <svg viewBox="0 0 24 24" aria-hidden="true">
                  <path d="M4 7h10m-10 5h16M4 17h10" />
                </svg>
                <span>미세먼지</span><strong>{{ pm25Label }}</strong>
              </span>
            </div>
          </div>
          <p v-else>확인 가능한 날씨 정보가 없어요.</p>
          <div v-if="forecastDay" class="pulse-tags">
            <span v-for="reason in pulseReasons" :key="reason">{{ reason }}</span>
          </div>
          <details @toggle="$event.target.open && suggestReplacement()">
            <summary>실내 대체 후보 보기</summary>
            <p v-if="replacementLoading">주변 문화시설을 찾는 중…</p>
            <p v-else-if="spotError">{{ spotError }}</p>
            <div v-for="spot in alternatives" :key="spot.id" class="replacement">
              <span v-if="spotImage(spot)" class="replacement-thumb">
                <img
                  :src="spotImage(spot)"
                  alt=""
                  @error="failedSpotImages.add(spotImage(spot))"
                />
              </span>
              <span v-else class="replacement-thumb fallback" aria-hidden="true">{{
                spot.name.slice(0, 1)
              }}</span>
              <div class="replacement-copy">
                <strong>{{ spot.name }}</strong
                ><small>{{ spot.address || spot.category }}</small>
              </div>
              <button
                class="pin-button"
                @click="pin(spot)"
                :aria-pressed="prep.spot?.id === spot.id"
              >
                {{ prep.spot?.id === spot.id ? '고정 해제' : '고정' }}
              </button>
            </div>
          </details>
        </section>
        <section class="checklist-view">
          <header class="view-heading">
            <div>
              <p>함께 준비하기</p>
              <h3>{{ activeTab === 'overview' ? '출발 전 해야 할 일' : '공동 체크리스트' }}</h3>
            </div>
            <span>{{ completedTasks }}/{{ prep.checklist.length }} 완료</span>
          </header>
          <form class="add-row" @submit.prevent="addTask">
            <input
              v-model.trim="taskDraft.title"
              maxlength="80"
              required
              placeholder="할 일을 입력하세요"
              @focus="taskDetails = true"
            />
            <button type="submit">{{ editing ? '저장' : '추가' }}</button
            ><button
              type="button"
              class="details-toggle"
              :aria-expanded="taskDetails"
              @click="taskDetails = !taskDetails"
            >
              상세
            </button>
            <button v-if="editing" type="button" @click="resetTask">취소</button>
            <div v-if="taskDetails" class="task-details">
              <select v-model="taskDraft.assignee" aria-label="담당자">
                <option value="">공동</option>
                <option v-for="member in members" :key="member.userId" :value="member.userId">
                  {{ role(member.userId) }}
                </option>
              </select>
              <input v-model="taskDraft.due" type="date" aria-label="마감일" />
            </div>
          </form>
          <ul class="task-list">
            <li v-for="task in prep.checklist" :key="task.id">
              <input
                v-model="task.done"
                :aria-label="task.title"
                type="checkbox"
                @change="record(task, task.done ? '완료' : '완료 취소')"
              />
              <div class="task-copy">
                <strong :class="{ done: task.done }">{{ task.title }}</strong>
              </div>
              <div class="task-actions">
                <button type="button" @click="edit(task)">수정</button
                ><button type="button" aria-label="할 일 삭제" @click="removeTask(task.id)">×</button>
              </div>
              <span class="task-meta"
                >{{ role(task.assignee) }} · {{ task.due || '날짜 미정' }}</span
              >
            </li>
          </ul>
          <p v-if="!prep.checklist.length">등록된 할 일이 없어요.</p>
          <div v-if="activeTab === 'checklist'" class="history">
            <h4>최근 변경 기록</h4>
            <p v-if="!prep.history.length">아직 변경 기록이 없어요.</p>
            <p v-for="entry in prep.history" :key="entry.id">
              <small>{{ new Date(entry.at).toLocaleString('ko-KR') }} · {{ entry.by }}</small
              >{{ entry.title }} · {{ entry.action }}
            </p>
          </div>
        </section>
        <section v-if="activeTab === 'overview'" class="packing-card">
          <header>
            <h3>챙길 것</h3>
            <span>{{ packList.filter((i) => i.done).length }}/{{ packList.length }}</span>
          </header>
          <div class="switch">
            <button
              v-for="label in ['공용', '개인']"
              :key="label"
              :aria-pressed="scope === label"
              @click="scope = label"
            >
              {{ label }}
            </button>
          </div>
          <small v-if="scope === '개인'">내 계정의 이 브라우저에만 저장돼요.</small>
          <div v-if="packingSuggestions.length" class="suggestion-pills">
            <button
              v-for="title in packingSuggestions"
              :key="title"
              type="button"
              @click="pack([title])"
            >
              + {{ title }}
            </button>
          </div>
          <form @submit.prevent="pack([packTitle])" class="add-row">
            <input
              v-model.trim="packTitle"
              maxlength="80"
              placeholder="준비물 입력"
              required
            /><button>추가</button>
          </form>
          <p v-if="packMessage" role="status">{{ packMessage }}</p>
          <div class="packing-grid">
            <div v-for="item in packList" :key="item.id" class="packing-chip">
              <label
                ><input type="checkbox" v-model="item.done" @change="savePack" />
                <TravelIcon name="채택" />
                <span :class="{ done: item.done }">{{ item.title }}</span></label
              >
              <button aria-label="준비물 삭제" @click="removePack(item)">×</button>
            </div>
          </div>
        </section>
      </div>
      <div v-else-if="activeTab === 'budget'" class="budget-view">
        <header class="view-heading">
          <div>
            <p>여행 가계부</p>
            <h3>예산과 정산</h3>
          </div>
          <strong>{{ formatWon(totalExpense) }}</strong>
        </header>
        <form class="add-row expense-row" @submit.prevent="addExpense">
          <input
            v-model.trim="expenseDraft.title"
            maxlength="80"
            required
            placeholder="지출 항목"
          />
          <select v-model="expenseDraft.payer" aria-label="결제한 사람">
            <option v-for="member in members" :key="member.userId" :value="member.userId">
              {{ role(member.userId) }}
            </option>
          </select>
          <input
            v-model.number="expenseDraft.amount"
            type="number"
            min="1"
            step="1"
            max="999999999"
            required
            placeholder="금액"
          />
          <select v-model="split" aria-label="분담 방식">
            <option>균등</option>
            <option>개별</option>
          </select>
          <button type="submit" :disabled="!validExpense">기록</button>
          <div class="shares" v-if="split === '개별'">
            <label v-for="m in members" :key="m.userId"
              >{{ m.name
              }}<input
                type="number"
                min="0"
                step="1"
                v-model.number="amounts[m.userId]"
                placeholder="0" /></label
            ><span>남은 금액 {{ formatWon(expenseDraft.amount - assigned) }}</span>
          </div>
        </form>
        <div class="budget-grid">
          <section>
            <h4>지출 내역</h4>
            <ul class="expense-list">
              <li v-for="expense in prep.expenses" :key="expense.id">
                <div>
                  <strong>{{ expense.title }}</strong>
                  <span>{{ memberName(expense.payer) }} · {{ expense.split || '균등' }}</span>
                </div>
                <strong>{{ formatWon(expense.amount) }}</strong>
                <button type="button" aria-label="지출 삭제" @click="removeExpense(expense.id)">
                  ×
                </button>
              </li>
            </ul>
            <p v-if="!prep.expenses.length" class="empty-note">아직 기록된 지출이 없어요.</p>
          </section>
          <section>
            <h4>정산 결과</h4>
            <p class="share-note">균등 분담 시 남는 금액은 참여자 순서대로 1원씩 나눠요.</p>
            <ul class="settlement-list">
              <li v-for="row in settlement" :key="row.userId">
                <div>
                  {{ row.name
                  }}<small>결제 {{ formatWon(row.paid) }} · 부담 {{ formatWon(row.share) }}</small>
                </div>
                <strong :class="{ receive: row.balance > 0 }">
                  {{ row.balance > 0 ? '받기 ' : row.balance < 0 ? '보내기 ' : '정산 완료' }}
                  {{ row.balance === 0 ? '' : formatWon(Math.abs(row.balance)) }}
                </strong>
              </li>
            </ul>
          </section>
        </div>
      </div>

      <div v-else class="briefing-view">
        <header class="view-heading">
          <div>
            <p>출발 전 한 장으로</p>
            <h3>여행 브리핑</h3>
          </div>
          <button type="button" @click="printBriefing">브리핑 출력</button>
        </header>
        <p>여행방 참여자 모두가 볼 수 있는 정보예요.</p>
        <div class="briefing-card">
          <section>
            <span>여행 정보</span>
            <strong>{{ room.title }}</strong>
            <p>{{ tripDateLabel }} · {{ regionName }}</p>
            <p>참여자 {{ room.memberCount }}명 · 일정 {{ planStops }}곳</p>
          </section>
          <div v-for="(label, key) in fields" :key="key">
            <label :for="'brief-' + key">{{ label }}</label>
            <div class="line">
              <input
                :id="'brief-' + key"
                v-model="prep.briefing[key]"
                maxlength="200"
                @change="save"
                :placeholder="label + ' 입력'"
              /><button :disabled="!prep.briefing[key]" @click="copy(key, prep.briefing[key])">
                {{ copied === key ? '복사됨' : '복사' }}
              </button>
            </div>
          </div>
          <label>
            <span>출발 전 메모</span>
            <textarea
              v-model="prep.briefing.note"
              rows="3"
              @change="save"
              placeholder="함께 확인할 메모를 남겨주세요"
            />
          </label>
        </div>
      </div>
      <section v-if="activeTab === 'briefing'" class="pinned">
        <h4>고정한 실내 대체 장소</h4>
        <template v-if="prep.spot"
          ><strong>{{ prep.spot.name }}</strong>
          <p>{{ prep.spot.address }}</p>
          <button v-if="prep.spot.address" @click="copy('spot', prep.spot.address)">
            {{ copied === 'spot' ? '복사됨' : '주소 복사' }}</button
          ><button @click="pin(prep.spot)">고정 해제</button></template
        >
        <button v-else @click="activeTab = 'overview'">한눈에 보기에서 실내 후보 선택</button>
        <p role="status">{{ copyError }}</p>
      </section>
    </template>
  </section>
</template>

<script setup>
import { computed, onMounted, reactive, ref } from 'vue'
import { travelApi } from '@/services/travelApi'
import { tripsApi } from '@/api/trips'
import { roomRegionName } from '@/config/places'

const props = defineProps({
  room: { type: Object, required: true },
  places: { type: Array, default: () => [] },
})

const tabs = [
  { id: 'overview', label: '한눈에 보기' },
  // { id: 'checklist', label: '공동 체크' },
  { id: 'budget', label: '예산·정산' },
  { id: 'briefing', label: '출발 브리핑' },
]
const activeTab = ref('overview')
const loading = ref(true)
const saving = ref(false)
const loadError = ref('')
const saveError = ref('')
const weatherLoading = ref(false)
const weatherError = ref('')
const weather = ref(null)
const plan = ref(null)

const replacementLoading = ref(false)

const defaultPrep = () => ({
  checklist: [
    { id: 'stay', title: '숙소 예약하기', assignee: '', due: '', done: false },
    { id: 'transport', title: '교통 예약하기', assignee: '', due: '', done: false },
    { id: 'booking', title: '예약 정보 한곳에 정리하기', assignee: '', due: '', done: false },
    { id: 'pack', title: '짐 체크리스트 확인하기', assignee: '', due: '', done: false },
    { id: 'depart', title: '출발 전 일정과 날씨 확인하기', assignee: '', due: '', done: false },
  ],
  history: [],
  spot: null,
  expenses: [],
  packing: [
    { id: 'charger', title: '충전기', done: false },
    { id: 'battery', title: '보조배터리', done: false },
  ],
  briefing: {
    reservation: '',
    address: '',
    accommodation: '',
    transport: '',
    contact: '',
    note: '',
  },
})

const prep = reactive(defaultPrep())
const taskDraft = reactive({ title: '', assignee: '', due: '' })
const expenseDraft = reactive({ title: '', payer: '', amount: null })

function normalized(data) {
  const base = defaultPrep()
  return {
    history: Array.isArray(data?.history) ? data.history : [],
    spot: data?.spot || null,
    checklist: Array.isArray(data?.checklist) ? data.checklist : base.checklist,
    expenses: Array.isArray(data?.expenses) ? data.expenses : [],
    packing: Array.isArray(data?.packing) ? data.packing : base.packing,
    briefing: { ...base.briefing, ...(data?.briefing || {}) },
  }
}

function merge(data) {
  Object.assign(prep, normalized(data))
}

function id() {
  return globalThis.crypto?.randomUUID?.() || String(Date.now())
}

const members = computed(() =>
  (props.room.participants || []).map((member) => ({
    userId: member.userId,
    name: member.name,
  })),
)

const tripDateLabel = computed(() => {
  const start = props.room.dates?.startDate
  const end = props.room.dates?.endDate
  if (!start) return '날짜 미정'
  if (!end || end === start) return start
  return start + ' ~ ' + end
})

const regionName = computed(() => roomRegionName(props.room))

const daysUntil = computed(() => {
  const start = props.room.dates?.startDate
  if (!start) return null
  const now = new Date()
  const today = new Date(now.getFullYear(), now.getMonth(), now.getDate())
  const target = new Date(start + 'T00:00:00')
  return Math.ceil((target - today) / 86400000)
})

const daysUntilLabel = computed(() => {
  if (daysUntil.value === null) return '출발 날짜를 정해 주세요'
  if (daysUntil.value < 0) return '여행 중'
  if (daysUntil.value === 0) return '오늘 출발'
  return '출발까지 D-' + daysUntil.value
})

const completedTasks = computed(() => prep.checklist.filter((task) => task.done).length)
const completedPacking = computed(() => prep.packing.filter((item) => item.done).length)
const briefFilled = computed(
  () => Object.values(prep.briefing).filter((value) => String(value || '').trim()).length,
)

const prepScore = computed(() => {
  const checklist = prep.checklist.length ? (completedTasks.value / prep.checklist.length) * 45 : 0
  const packing = prep.packing.length ? (completedPacking.value / prep.packing.length) * 20 : 0
  const briefing = (briefFilled.value / 6) * 20
  const budget = prep.expenses.length ? 15 : 0
  return Math.round(checklist + packing + briefing + budget)
})

const confirmedPlace = computed(() =>
  props.places.find((place) => props.room.confirmedIds?.includes(place.id)),
)

const forecastDay = computed(() => {
  const rows = weather.value?.forecast || []
  const date = props.room.dates?.startDate
  return rows.find((row) => row.date === date) || rows[0] || null
})

const pm25Label = computed(() => {
  const pm25 = weather.value?.airQuality?.pm25
  if (pm25 == null) return '정보 없음'
  if (pm25 <= 15) return '좋음'
  if (pm25 <= 35) return '보통'
  if (pm25 <= 75) return '나쁨'
  return '매우 나쁨'
})

const pulseScore = computed(() => {
  let score = 100
  if ((forecastDay.value?.rainProbability || 0) >= 60) score -= 28
  else if ((forecastDay.value?.rainProbability || 0) >= 40) score -= 14
  const pm25 = weather.value?.airQuality?.pm25
  if (pm25 > 75) score -= 24
  else if (pm25 > 35) score -= 12
  const stops = plan.value?.timetable?.length || 0
  if (stops >= 7) score -= 14
  else if (stops >= 5) score -= 7
  const travel =
    plan.value?.timetable?.reduce((sum, stop) => sum + (stop.travelMinutes || 0), 0) || 0
  if (travel >= 180) score -= 10
  return Math.max(35, score)
})

const pulseState = computed(() => {
  if (pulseScore.value >= 80) return { class: 'good', label: '좋음' }
  if (pulseScore.value >= 60) return { class: 'care', label: '주의' }
  return { class: 'change', label: '변경 권장' }
})

const pulseReasons = computed(() => {
  const reasons = []
  if ((forecastDay.value?.rainProbability || 0) >= 40)
    reasons.push('비 예보가 있어 야외 일정 확인이 필요해요.')
  const pm25 = weather.value?.airQuality?.pm25
  if (pm25 > 35) reasons.push('미세먼지가 높아 실내 일정이 더 편할 수 있어요.')
  const stops = plan.value?.timetable?.length || 0
  if (stops >= 5) reasons.push('일정이 꽉 차 있어 이동 여유를 확인해요.')
  if (!reasons.length) reasons.push('현재 일정과 환경은 무리 없이 진행할 수 있어요.')
  return reasons
})

const packingSuggestions = computed(() => {
  const suggestions = []
  if (weather.value?.airQuality?.pm25 > 35) suggestions.push('마스크')
  if ((forecastDay.value?.rainProbability || 0) >= 40) suggestions.push('우산')
  if ((forecastDay.value?.uv || 0) >= 5) suggestions.push('선크림')
  if (props.room.dates?.startDate !== props.room.dates?.endDate) suggestions.push('세면도구')
  return suggestions.filter((title) => !packList.value.some((item) => item.title === title))
})

const totalExpense = computed(() =>
  prep.expenses.reduce((sum, expense) => sum + Number(expense.amount || 0), 0),
)
const split = ref('균등'),
  amounts = ref({})
const assigned = computed(() =>
  members.value.reduce((n, m) => n + Number(amounts.value[m.userId] || 0), 0),
)
const validExpense = computed(
  () =>
    expenseDraft.amount > 0 &&
    members.value.length &&
    (split.value === '균등' || assigned.value === expenseDraft.amount),
)
function shares(amount) {
  const count = members.value.length
  return Object.fromEntries(
    members.value.map((m, i) => [
      m.userId,
      Math.floor(amount / count) + (i < amount % count ? 1 : 0),
    ]),
  )
}
const settlement = computed(() => {
  const rows = new Map(members.value.map((m) => [String(m.userId), { ...m, paid: 0, share: 0 }]))
  function row(key) {
    const id = String(key)
    if (!rows.has(id)) rows.set(id, { userId: id, name: '이전 참여자', paid: 0, share: 0 })
    return rows.get(id)
  }
  for (const e of prep.expenses) {
    row(e.payer).paid += Number(e.amount)
    for (const [uid, amount] of Object.entries(e.shares || shares(e.amount)))
      row(uid).share += Number(amount)
  }
  return [...rows.values()].map((r) => ({ ...r, balance: r.paid - r.share }))
})
const planStops = computed(() => plan.value?.timetable?.length || 0)

function memberName(userId) {
  return members.value.find((member) => member.userId === userId)?.name || '공동'
}

function formatWon(value) {
  return Math.round(value || 0).toLocaleString('ko-KR') + '원'
}

function weatherCodeLabel(code) {
  if (code === 0) return '맑음'
  if (code <= 3) return '구름 조금'
  if (code <= 48) return '안개'
  if (code <= 67) return '비'
  if (code <= 77) return '눈'
  if (code <= 82) return '소나기'
  return '천둥'
}

async function load() {
  loading.value = true
  loadError.value = ''
  try {
    merge(await tripsApi.prep(props.room.id))
  } catch (failure) {
    loadError.value = failure.message
  } finally {
    loading.value = false
  }
  try {
    plan.value = await tripsApi.plan(props.room.id)
  } catch {
    plan.value = null
  }
  await loadWeather()
}

async function loadWeather() {
  if (!confirmedPlace.value) return
  weatherLoading.value = true
  weatherError.value = ''
  try {
    weather.value = await travelApi.request(
      '/weather/' + encodeURIComponent(confirmedPlace.value.id),
    )
  } catch (failure) {
    weatherError.value = failure.message
  } finally {
    weatherLoading.value = false
  }
}

let pending = false
async function save() {
  if (loading.value || loadError.value) return
  pending = true
  if (saving.value) return
  saving.value = true
  saveError.value = ''
  try {
    while (pending) {
      pending = false
      await tripsApi.savePrep(props.room.id, JSON.parse(JSON.stringify(prep)))
    }
  } catch (e) {
    saveError.value = e.message
  } finally {
    saving.value = false
  }
}
defineExpose({
  canFinish: () => !loading.value && !saving.value && !loadError.value && !saveError.value,
})
const editing = ref(null)
function role(uid) {
  return uid ? (uid === props.room.hostId ? '방장' : '참여자') + ' · ' + memberName(uid) : '공동'
}
function record(task, action) {
  prep.history.unshift({
    id: id(),
    at: Date.now(),
    by: memberName(props.room.userId),
    title: task.title,
    action,
  })
  prep.history = prep.history.slice(0, 12)
  save()
}
function resetTask() {
  editing.value = null
  Object.assign(taskDraft, { title: '', assignee: '', due: '' })
}
function edit(task) {
  editing.value = task.id
  Object.assign(taskDraft, { title: task.title, assignee: task.assignee, due: task.due })
}
function addTask() {
  if (!taskDraft.title) return
  const existing = prep.checklist.find((t) => t.id === editing.value)
  const task = Object.assign(existing || { id: id(), done: false }, taskDraft)
  if (!existing) prep.checklist.push(task)
  record(task, existing ? '수정' : '추가')
  resetTask()
}
function removeTask(taskId) {
  const [task] = prep.checklist.splice(
    prep.checklist.findIndex((t) => t.id === taskId),
    1,
  )
  if (editing.value === taskId) resetTask()
  record(task, '삭제')
}
function addExpense() {
  if (!expenseDraft.title || !validExpense.value) return
  const portions =
    split.value === '균등'
      ? shares(expenseDraft.amount)
      : Object.fromEntries(
          members.value.map((m) => [m.userId, Number(amounts.value[m.userId] || 0)]),
        )
  prep.expenses.push({ ...expenseDraft, id: id(), shares: portions, split: split.value })
  expenseDraft.title = ''
  expenseDraft.amount = null
  amounts.value = {}
  save()
}
function removeExpense(expenseId) {
  prep.expenses = prep.expenses.filter((expense) => expense.id !== expenseId)
  save()
}

const scope = ref('공용'),
  personal = ref([]),
  packTitle = ref(''),
  packMessage = ref('')
const storageKey = 'prep-packing:' + JSON.stringify([props.room.id, props.room.userId])
try {
  const data = JSON.parse(localStorage.getItem(storageKey))
  if (Array.isArray(data)) personal.value = data
} catch {
  packMessage.value = '개인 목록을 불러올 수 없어요.'
}
const packList = computed(() => (scope.value === '개인' ? personal.value : prep.packing))
function removePack(item) {
  packList.value.splice(packList.value.indexOf(item), 1)
  savePack()
}
function savePack() {
  packMessage.value = ''
  if (scope.value === '공용') return save()
  try {
    localStorage.setItem(storageKey, JSON.stringify(personal.value))
  } catch {
    packMessage.value = '개인 목록을 이 브라우저에 저장할 수 없어요.'
  }
}
function pack(items) {
  const fresh = items.filter((title) => title && !packList.value.some((i) => i.title === title))
  if (!fresh.length) {
    packMessage.value = '이미 추가했거나 빈 항목이에요.'
    return
  }
  for (const title of fresh) packList.value.push({ id: id(), title, done: false })
  packTitle.value = ''
  savePack()
}
const fields = {
  accommodation: '숙소 또는 집결 장소',
  transport: '교통 정보',
  reservation: '예약번호',
  address: '주소',
  contact: '비상 연락처',
}
const copied = ref(''),
  copyError = ref('')
async function copy(key, value) {
  try {
    await navigator.clipboard.writeText(value)
    copied.value = key
    copyError.value = ''
    setTimeout(() => {
      if (copied.value === key) copied.value = ''
    }, 1600)
  } catch {
    copyError.value = '복사가 차단됐어요. 내용을 직접 선택해 복사해 주세요.'
  }
}
const alternatives = ref([]),
  spotError = ref('')
function pin(spot) {
  prep.spot =
    prep.spot?.id === spot.id ? null : { id: spot.id, name: spot.name, address: spot.address || '' }
  save()
}
async function suggestReplacement() {
  if (replacementLoading.value) return
  replacementLoading.value = true
  spotError.value = ''
  try {
    const anchor = confirmedPlace.value
    const result = await travelApi.searchPlaces(
      props.room.region,
      '문화시설',
      1,
      undefined,
      anchor?.lat && anchor?.lng ? { lat: anchor.lat, lng: anchor.lng, radius: 5000 } : {},
    )
    alternatives.value = result.places
      .filter((p) => !props.room.confirmedIds?.includes(p.id))
      .slice(0, 3)
    if (!alternatives.value.length) spotError.value = '주변에서 다른 문화시설을 찾지 못했어요.'
  } catch (e) {
    spotError.value = e.message
  } finally {
    replacementLoading.value = false
  }
}
function printBriefing() {
  window.print()
}

onMounted(() => {
  expenseDraft.payer = props.room.userId || members.value[0]?.userId || ''
  load()
})
</script>

<style scoped>
.state-note {
  position: absolute;
  clip-path: inset(50%);
}
.prep-hub {
  color: var(--color-text);
  display: grid;
  gap: var(--space-4);
  grid-template-columns: minmax(0, 1fr);
  font-size: 0.925rem;
  line-height: 1.55;
}
.prep-hub :is(h2, h3, h4, strong, summary) {
  color: var(--color-primary);
}
.prep-hub h2 {
  font-size: clamp(1.5rem, 3vw, 2rem);
  margin-bottom: 0.35rem;
}
.prep-hub h3 {
  font-size: 1.2rem;
}
.prep-hub :is(header, .pulse-heading, .line, li, .suggest) {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 0.65rem;
}
.prep-hero {
  padding: 1rem 0.25rem;
}
.hero-copy span,
.view-heading > span,
.packing-card header span,
.budget-view strong,
.history small {
  color: var(--color-primary);
  font-family: var(--flight-type);
}
.hero-copy h2 {
  font-family: inherit;
}
.hero-copy p,
.pulse-heading p,
.view-heading p,
summary {
  font-weight: 700;
  letter-spacing: 0.06em;
  font-size: 0.82rem;
}
.pulse-heading p {
  text-transform: uppercase;
}
.readiness {
  flex: none;
  display: grid;
  place-items: center;
  width: clamp(4.6rem, 8vw, 6rem);
  aspect-ratio: 1;
  border-radius: 50%;
  background:
    radial-gradient(closest-side, var(--paper) 83%, transparent 85%),
    conic-gradient(var(--color-primary) calc(var(--score) * 1%), var(--sky) 0);
  font: 800 1.25rem var(--flight-type);
}
.prep-tabs {
  display: flex;
  gap: clamp(0.75rem, 3vw, 2.25rem);
  overflow: auto;
  border-bottom: 1px solid var(--color-border);
}
.prep-hub button,
.prep-hub input:not([type='checkbox']),
.prep-hub select,
.prep-hub textarea {
  border-radius: var(--radius-control);
  border: 1px solid var(--color-border);
  background: var(--paper);
  font: inherit;
  color: var(--color-primary);
  padding: 0.52rem 0.75rem;
  min-width: 0;
}
.prep-hub button {
  font-size: 0.875rem;
  font-weight: 700;
  cursor: pointer;
  white-space: nowrap;
  flex: none;
}
.prep-tabs button {
  border: 0;
  border-radius: 0;
  border-bottom: 3px solid transparent;
  background: none;
  padding: 0.75rem 0;
  color: var(--ink-muted);
}
.prep-tabs button[aria-current] {
  color: var(--color-primary);
  border-color: currentColor;
}
.prep-hub button:hover:enabled,
.prep-hub [aria-pressed='true'] {
  background: var(--sky);
}
.prep-hub button:disabled {
  opacity: 0.55;
  cursor: default;
}
.overview-grid,
.budget-grid,
.briefing-card {
  display: grid;
  grid-template-columns: repeat(2, minmax(0, 1fr));
  gap: var(--space-4);
  align-items: start;
}
.overview-grid {
  grid-template-columns: minmax(0, 1.4fr) minmax(0, 1fr);
}
.pulse-card,
.checklist-view,
.packing-card,
.budget-view,
.briefing-view,
.pinned {
  display: grid;
  grid-template-columns: minmax(0, 1fr);
  gap: 1rem;
  background: var(--paper);
  border: 1px solid var(--color-border);
  border-radius: var(--radius-card);
  padding: clamp(1rem, 2vw, 1.5rem);
  box-shadow: var(--rest);
}
.pulse-card {
  grid-column: 2;
  grid-row: 1;
}
.overview-grid .checklist-view {
  grid-row: 1/3;
}
.packing-card {
  grid-column: 2;
}
.condition-row,
.condition-row div,
.switch,
.shares,
.add-row,
.packing-card label {
  display: flex;
  align-items: center;
  flex-wrap: wrap;
  gap: 0.5rem;
}
.condition-row small,
.shares {
  width: 100%;
}
.condition-row div > *,
.pulse-score,
.view-heading > span {
  background: var(--cloud);
  padding: 0.3rem 0.6rem;
  border-radius: var(--radius-control);
  font-size: 0.85rem;
  color: var(--color-primary);
  white-space: nowrap;
}
.pulse-score,
.view-heading > span {
  background: var(--sky);
  font-weight: 700;
}
summary {
  cursor: pointer;
}
.prep-hub small,
.task-list span,
.expense-list span {
  display: block;
  font-size: 0.82rem;
  color: var(--ink-muted);
}
.prep-hub ul {
  list-style: none;
  padding: 0;
  margin: 0;
}
.prep-hub li,
.line,
.history p,
details {
  padding: 0.75rem 0;
  border-top: 1px solid var(--color-border);
}
.line {
  padding-bottom: 0;
}
.prep-hub li > div,
.line > div,
.line label {
  flex: 1;
  min-width: 0;
  overflow-wrap: anywhere;
}
.prep-hub li button,
.line button {
  padding: 0.35rem 0.55rem;
}
.prep-hub input[type='checkbox'] {
  width: 1.1rem;
  height: 1.1rem;
  accent-color: var(--color-primary);
  flex: none;
}
.done {
  text-decoration: line-through;
  opacity: 0.65;
}
.suggest,
.add-row {
  background: var(--cloud);
  padding: 0.75rem;
  border-radius: var(--radius-control);
  flex-wrap: wrap;
}
.add-row input,
.add-row select,
.line input,
.shares label {
  flex: 1 1 7rem;
  max-width: 100%;
}
.add-row input:first-child {
  flex-basis: 12rem;
}
.add-row button[type='submit'],
.add-row button:not([type]),
.suggest button {
  background: var(--color-primary);
  color: var(--color-on-brand);
}
.add-row button:hover:enabled,
.suggest button:hover:enabled {
  color: var(--color-primary);
}
.shares input,
.briefing-card textarea {
  display: block;
  width: 100%;
}
.briefing-card .line {
  border: 0;
  padding-top: 0.4rem;
}
.briefing-card section,
.briefing-card > label {
  grid-column: 1/-1;
}
.pinned button {
  justify-self: start;
}
.state-error,
.weather-error {
  color: var(--color-primary);
  font-weight: 700;
}
@media (max-width: 850px) {
  .overview-grid,
  .budget-grid,
  .briefing-card {
    grid-template-columns: minmax(0, 1fr);
  }
  .pulse-card,
  .packing-card,
  .overview-grid .checklist-view {
    grid-area: auto;
  }
  .prep-hub li {
    gap: 0.35rem;
  }
  .prep-tabs button {
    font-size: 0.82rem;
  }
  .prep-hub header {
    flex-wrap: wrap;
  }
}
@media print {
  .prep-tabs,
  .prep-hub button,
  .state-note,
  .state-error {
    display: none;
  }
  .prep-hub section,
  .briefing-view {
    box-shadow: none;
  }
}
</style>
