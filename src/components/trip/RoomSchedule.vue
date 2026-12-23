<script setup>
import { computed, onMounted, onBeforeUnmount, reactive, ref, watch } from 'vue'
import PlaceThumbnail from './PlaceThumbnail.vue'
import { travelApi } from '@/services/travelApi'
const props = defineProps({ room: Object, places: Array })
const emit = defineEmits(['saved', 'draft-shared'])
const owner = computed(() => props.room.host === 'me')
const path = '/rooms/' + encodeURIComponent(props.room.id)
const defaultDraft = () => ({
  name: props.room.name + ' 여행 일정',
  start: '10:00',
  end: '20:00',
  origin: '',
  destination: '',
  startDate: null,
  endDate: null,
  stays: {},
  visitDates: {},
  notes: {},
  preference: '',
  includeRecommendations: false,
  explanation: '',
})
const draft = reactive(defaultDraft())
const order = ref(null),
  savedVersion = ref(null),
  plan = ref(null),
  ready = ref(false),
  saving = ref(false),
  pending = ref(false),
  message = ref(''),
  error = ref(''),
  conflict = ref(false),
  copyField = ref(null),
  copyMessage = ref('')
const aiDrafting = ref(false),
  aiExplanation = ref(''),
  sharedState = ref(null)
const catalog = ref([])
const preferenceOpen = ref(false)
const editingStop = ref(null)
const ids = computed(() => {
  if (!owner.value) return plan.value?.ids || props.room.confirmedIds
  return (pending.value ? order.value : plan.value?.ids) || order.value || props.room.confirmedIds
})
const byId = computed(
  () =>
    new Map(
      [...props.places, ...catalog.value, ...(plan.value?.places || [])].map((p) => [p.id, p]),
    ),
)
const adopted = (id) => props.room.confirmedIds.includes(id)
function remember(next) {
  if (next?.places)
    catalog.value = [...new Map([...catalog.value, ...next.places].map((p) => [p.id, p])).values()]
}
function applyPlan(next) {
  remember(next)
  plan.value = next
}
const stops = computed(
  () => new Map(plan.value?.timetable.map((stop) => [stop.placeId, stop]) || []),
)
const duration = computed(() =>
  plan.value
    ? plan.value.timetable.reduce(
        (sum, s) => sum + s.travelMinutes + s.stay,
        plan.value.finalTravelMinutes,
      )
    : 0,
)
const name = (id) => byId.value.get(id)?.name || id
const scheduledDays = computed(
  () => new Set(plan.value?.timetable.map((stop) => stop.date || plan.value.startDate || '')).size,
)
const settingsSummary = computed(() => {
  const input = owner.value ? draft : plan.value
  if (!input) return ''
  const endpoints =
    !input.origin && !input.destination
      ? '출발/도착 미지정'
      : `출발 ${name(input.origin) || '미지정'} · 도착 ${name(input.destination) || '미지정'}`
  return `${input.start}~${input.end} · ${endpoints}`
})
function dateLabel(date) {
  return new Date(date + 'T00:00:00Z').toLocaleDateString('ko-KR', {
    month: 'long',
    day: 'numeric',
    weekday: 'short',
    timeZone: 'UTC',
  })
}
function hasLeg(id, i) {
  const stop = stops.value.get(id)
  return Boolean((i || plan.value?.origin) && stop?.travelMinutes)
}
function openSettings(event) {
  const details = event.target.closest('details')
  if (details) details.open = true
}
const payload = computed(() => ({
  ...draft,
  stays: Object.fromEntries(Object.entries(draft.stays).filter(([, v]) => v !== '')),
  visitDates: { ...draft.visitDates },
  notes: { ...draft.notes },
  ids: order.value,
}))
const copyText = computed(() =>
  [
    draft.name,
    `활동 시간 ${draft.start} ~ ${draft.end}`,
    draft.origin ? '출발지 ' + name(draft.origin) : '',
    ...ids.value.map((id, i) => {
      const stop = stops.value.get(id)
      const day = draft.visitDates[id] || stop?.date
      const stay = draft.stays[id] || stop?.stay
      return [`${i + 1}. ${name(id)}`, day, stay ? `체류 ${stay}분` : '', draft.notes[id]]
        .filter(Boolean)
        .join(' · ')
    }),
    draft.destination ? '도착지 ' + name(draft.destination) : '',
  ]
    .filter(Boolean)
    .join('\n'),
)
async function copySchedule() {
  try {
    await navigator.clipboard.writeText(copyText.value)
    copyMessage.value = '편집한 시간표를 복사했어요.'
  } catch {
    copyField.value?.focus()
    copyField.value?.select()
    copyMessage.value = '선택된 내용을 복사해 주세요.'
  }
}
let planRequest
let skipRoute = false
async function load() {
  planRequest?.abort()
  const controller = (planRequest = new AbortController())
  const loadingForOwner = owner.value
  error.value = ''
  try {
    const { plan: stored } = await travelApi.request(
      path + '/plan',
      'GET',
      undefined,
      controller.signal,
    )
    if (controller.signal.aborted) return
    applyPlan(stored)
    sharedState.value = stored ? (stored.finalized !== false ? 'final' : 'draft') : null
    aiExplanation.value = stored?.explanation || ''
    if (loadingForOwner) {
      conflict.value = false
      copyMessage.value = ''
      savedVersion.value = stored?.version ?? null
      const input = defaultDraft()
      for (const key of Object.keys(input)) input[key] = stored?.[key] ?? input[key]
      Object.assign(draft, input, {
        origin: stored ? (stored.origin ?? null) : input.origin,
        destination: stored ? (stored.destination ?? null) : input.destination,
        stays: { ...input.stays },
        visitDates: { ...input.visitDates },
        notes: { ...input.notes },
      })
      order.value = stored?.ids ?? null
    }
    ready.value = true
  } catch (e) {
    if (!controller.signal.aborted) error.value = e.message
  } finally {
    if (planRequest === controller) planRequest = null
  }
}
watch(
  owner,
  () => {
    ready.value = false
    pending.value = false
    editingStop.value = null
    preferenceOpen.value = false
    message.value = ''
    conflict.value = false
    copyMessage.value = ''
    aiExplanation.value = ''
    load()
  },
  { immediate: true, flush: 'sync' },
)
watch([ready, owner, payload], async ([loaded, editing, input], _, cleanup) => {
  if (!loaded || !editing || skipRoute) return
  const controller = new AbortController()
  cleanup(() => controller.abort())
  pending.value = true
  aiExplanation.value = ''
  error.value = ''
  message.value = ''
  try {
    const next = await travelApi.request(path + '/route', 'POST', input, controller.signal)
    if (!controller.signal.aborted) applyPlan(next)
  } catch (e) {
    if (!controller.signal.aborted) {
      error.value = e.message
      plan.value = null
    }
  } finally {
    if (!controller.signal.aborted) pending.value = false
  }
})
async function aiDraft() {
  if (!owner.value || aiDrafting.value || !ready.value || pending.value || saving.value) return
  aiDrafting.value = true
  aiExplanation.value = ''
  error.value = ''
  try {
    skipRoute = true
    const next = await travelApi.request(path + '/ai-route', 'POST', payload.value)
    applyPlan(next)
    order.value = next.ids
    draft.visitDates = { ...next.visitDates }
    draft.stays = { ...next.stays }
    draft.notes = { ...next.notes }
    draft.explanation = next.explanation || ''
    aiExplanation.value = next.explanation || '채택 장소의 동선을 정렬했어요.'
    await new Promise((resolve) => setTimeout(resolve, 0))
  } catch (e) {
    error.value = e.message
  } finally {
    skipRoute = false
    aiDrafting.value = false
  }
}
function move(i, step) {
  const next = [...ids.value]
  next.splice(i + step, 0, next.splice(i, 1)[0])
  order.value = next
}
function removeExtra(id) {
  if (adopted(id)) return
  order.value = ids.value.filter((p) => p !== id)
  delete draft.stays[id]
  delete draft.notes[id]
  delete draft.visitDates[id]
}
function changeMode(mixed) {
  if (draft.includeRecommendations === mixed) return
  if (!mixed) {
    order.value = ids.value.filter(adopted)
    for (const key of ['stays', 'notes', 'visitDates']) {
      draft[key] = Object.fromEntries(Object.entries(draft[key]).filter(([id]) => adopted(id)))
    }
  }
  draft.includeRecommendations = mixed
  draft.explanation = ''
  aiExplanation.value = ''
}
async function save(finalize = true) {
  if (
    !owner.value ||
    !ready.value ||
    saving.value ||
    pending.value ||
    aiDrafting.value ||
    !plan.value
  )
    return
  saving.value = true
  message.value = ''
  try {
    const stored = await travelApi.request(path + (finalize ? '/plan' : '/draft'), 'PUT', {
      ...payload.value,
      ids: plan.value.ids,
      version: savedVersion.value,
    })
    savedVersion.value = plan.value.version
    error.value = ''
    applyPlan(stored)
    sharedState.value = finalize ? 'final' : 'draft'
    message.value = finalize
      ? '최종 여행 플래너를 저장했어요.'
      : '의논용 초안을 공유했어요. 동행인 화면에도 반영돼요.'
    emit(finalize ? 'saved' : 'draft-shared')
  } catch (e) {
    error.value = e.message
    if (e.status === 409) {
      conflict.value = true
      if (
        window.confirm('다른 곳에서 시간표가 바뀌었어요. 현재 편집을 버리고 최신본을 불러올까요?')
      )
        await load()
    }
  } finally {
    saving.value = false
  }
}
let timer
function refreshShared() {
  if (!document.hidden && !owner.value && !planRequest) load()
}
onMounted(() => {
  timer = setInterval(refreshShared, 5000)
  window.addEventListener('focus', refreshShared)
})
onBeforeUnmount(() => {
  clearInterval(timer)
  planRequest?.abort()
  window.removeEventListener('focus', refreshShared)
})
</script>
<template>
  <section class="schedule" :class="{ 'stage-card stage-body': !ready || (!owner && !plan) }">
    <p v-if="error" class="schedule-error" role="alert">
      {{ error }} <button v-if="!ready || !owner" @click="load">다시 조회</button>
    </p>
    <p v-if="!ready && !error" role="status">저장된 시간표를 불러오는 중…</p>
    <p class="pending-route" v-if="ready && !owner && !plan">
      아직 공유된 일정 초안이 없어요. 방장이 초안을 공유하면 이곳에서 확인할 수 있어요.
    </p>
    <form v-if="ready && (owner || plan)" @submit.prevent="save(true)">
      <fieldset :disabled="saving || aiDrafting">
        <section v-if="owner" class="stage-card stage-body ai-controls">
          <div class="stage-heading">
            <h2>우리 여행의 AI 일정</h2>
            <small>채택한 {{ room.confirmedIds.length }}곳 포함</small>
          </div>
          <div class="ai-bar">
            <div class="ai-options">
              <div class="mode-switch" role="group" aria-label="AI 일정 구성 방식">
                <button
                  type="button"
                  :aria-pressed="!draft.includeRecommendations"
                  @click="changeMode(false)"
                >
                  채택한 여행지만
                </button>
                <button
                  type="button"
                  :aria-pressed="draft.includeRecommendations"
                  @click="changeMode(true)"
                >
                  AI 추천도 함께
                </button>
              </div>
              <button
                type="button"
                class="option-toggle"
                :aria-expanded="preferenceOpen"
                aria-controls="ai-preference"
                @click="preferenceOpen = !preferenceOpen"
              >
                요청 사항<span v-if="draft.preference" class="has-request"> · 입력됨</span>
                {{ preferenceOpen ? '▴' : '▾' }}
              </button>
            </div>
            <button
              class="primary generate"
              type="button"
              :disabled="aiDrafting || pending"
              @click="aiDraft"
            >
              {{ aiDrafting ? 'AI 구성 중…' : 'AI 일정 구성하기' }}
              <span v-if="!aiDrafting" aria-hidden="true">↗</span>
            </button>
          </div>
          <div v-show="preferenceOpen" id="ai-preference" class="preference">
            <label for="schedule-preference">동행인과 의논한 요청 사항</label>
            <textarea
              id="schedule-preference"
              v-model="draft.preference"
              maxlength="600"
              rows="1"
              placeholder="예: 점심 이후 카페 방문, 가까운 곳부터"
            />
            <small>다시 구성하면 날짜와 방문 순서가 새로 배치돼요.</small>
          </div>
          <details v-if="aiExplanation" class="ai-explanation">
            <summary>AI 일정 구성 근거 보기</summary>
            <p>{{ aiExplanation }}</p>
          </details>
        </section>
        <p v-else-if="plan" class="shared-status" role="status">
          {{
            sharedState === 'draft'
              ? '공유 초안 · 방장이 수정하면 반영됩니다.'
              : '최종 확정된 여행 일정'
          }}
        </p>
        <section class="stage-card timetable-card">
          <div class="stage-body timetable-content" :aria-busy="pending || aiDrafting">
            <div class="stage-heading timeline-heading">
              <h2>시간표 &amp; 동선</h2>
              <small v-if="pending || aiDrafting" role="status">{{
                aiDrafting ? 'AI 동선 구성 중…' : '시간표 계산 중…'
              }}</small>
              <small v-else-if="sharedState === 'draft'">초안 공유됨</small>
            </div>
            <div class="summary-strip" aria-label="일정 요약">
              <span
                ><b>{{ ids.length }}곳</b> 방문</span
              >
              <template v-if="plan">
                <span
                  >총 <b>{{ duration }}분</b></span
                >
                <span v-if="scheduledDays > 1"
                  ><b>{{ scheduledDays }}일</b> 방문 · {{ plan.start }} 시작 / 마지막
                  {{ plan.finish }} 종료</span
                >
                <span v-else
                  ><b>{{ plan.start }}~{{ plan.finish }}</b></span
                >
                <span v-if="plan.overMinutes" class="over" role="status"
                  >목표 시간 {{ plan.overMinutes }}분 초과</span
                >
              </template>
            </div>
            <TransitionGroup name="stops" tag="ol" class="schedule-timeline timeline" appear>
              <li
                v-for="(id, i) in ids"
                :key="id"
                :style="{ '--delay': Math.min(i, 8) * 35 + 'ms' }"
              >
                <div
                  v-if="
                    stops.get(id)?.date &&
                    (i === 0 || stops.get(id)?.date !== stops.get(ids[i - 1])?.date)
                  "
                  class="date-divider"
                >
                  {{ dateLabel(stops.get(id).date) }}
                </div>
                <div v-if="i === 0 && plan?.origin" class="route-endpoint">
                  <time>{{ plan.start }}</time
                  ><span class="endpoint-dot" aria-hidden="true"></span
                  ><span>출발 · {{ name(plan.origin) }}</span>
                </div>
                <div v-if="hasLeg(id, i)" class="travel-leg">
                  <span></span><span class="leg-line" aria-hidden="true"></span>
                  <span class="leg-caption">↓ 예상 도보 {{ stops.get(id).travelMinutes }}분</span>
                </div>
                <div class="station">
                  <div class="stamp">
                    <template v-if="stops.has(id)">
                      <div>
                        <strong>{{ stops.get(id).arrival }}</strong
                        ><small>도착</small>
                      </div>
                      <div>
                        <span>{{ stops.get(id).departure }}</span
                        ><small>출발</small>
                      </div>
                    </template>
                    <small v-else>계산 대기</small>
                  </div>
                  <div class="station-track" aria-hidden="true"><span></span><span></span></div>
                  <div class="station-body">
                    <div class="stop">
                      <PlaceThumbnail
                        v-if="byId.has(id)"
                        :place="byId.get(id)"
                        fallback="category"
                        class="stop-image"
                      />
                      <div class="stop-info">
                        <h3>
                          {{ name(id) }} <span v-if="!adopted(id)" class="ai-tag">AI 추가</span>
                        </h3>
                        <small
                          >{{ byId.get(id)?.category || '여행지'
                          }}<template v-if="stops.has(id)">
                            · 체류 {{ stops.get(id).stay }}분</template
                          ></small
                        >
                      </div>
                      <button
                        v-if="owner"
                        class="edit-toggle"
                        type="button"
                        :aria-label="name(id) + ' 일정 수정'"
                        :aria-expanded="editingStop === id"
                        :aria-controls="'stop-edits-' + i"
                        @click="editingStop = editingStop === id ? null : id"
                      >
                        {{ editingStop === id ? '닫기 ▴' : '수정 ▾' }}
                      </button>
                    </div>
                    <p
                      v-if="
                        (owner ? draft.notes[id] : plan?.notes?.[id]) &&
                        (!owner || editingStop !== id)
                      "
                      class="note-preview"
                    >
                      {{ owner ? draft.notes[id] : plan.notes[id] }}
                    </p>
                    <div
                      v-if="owner"
                      v-show="editingStop === id"
                      :id="'stop-edits-' + i"
                      class="stop-edits"
                    >
                      <div class="edits">
                        <label
                          >체류 시간(분)<input
                            type="number"
                            min="1"
                            max="1440"
                            v-model.number="draft.stays[id]"
                            @invalid="editingStop = id"
                            :placeholder="
                              String(stops.get(id)?.stay || byId.get(id)?.minutes || 60)
                            "
                        /></label>
                        <label v-if="room.dates && room.dates.startDate !== room.dates.endDate"
                          >방문일<input
                            type="date"
                            :value="draft.visitDates[id] || room.dates.startDate"
                            :min="room.dates.startDate"
                            :max="room.dates.endDate"
                            @change="draft.visitDates[id] = $event.target.value"
                            @invalid="editingStop = id"
                        /></label>
                        <div class="order-actions">
                          <button
                            type="button"
                            :aria-label="name(id) + ' 위로'"
                            :disabled="
                              i === 0 || stops.get(id)?.date !== stops.get(ids[i - 1])?.date
                            "
                            @click="move(i, -1)"
                          >
                            ↑ 위로
                          </button>
                          <button
                            type="button"
                            :aria-label="name(id) + ' 아래로'"
                            :disabled="
                              i === ids.length - 1 ||
                              stops.get(id)?.date !== stops.get(ids[i + 1])?.date
                            "
                            @click="move(i, 1)"
                          >
                            ↓ 아래로
                          </button>
                          <button v-if="!adopted(id)" type="button" @click="removeExtra(id)">
                            추천 제외
                          </button>
                        </div>
                      </div>
                      <label class="visit-note"
                        >방문 메모<input
                          v-model="draft.notes[id]"
                          maxlength="300"
                          placeholder="예약, 식사 등 의논한 내용"
                      /></label>
                    </div>
                  </div>
                </div>
              </li>
            </TransitionGroup>
            <div v-if="plan?.destination" class="final-leg">
              <div v-if="plan.finalTravelMinutes" class="travel-leg">
                <span></span><span class="leg-line" aria-hidden="true"></span
                ><span class="leg-caption">↓ 예상 도보 {{ plan.finalTravelMinutes }}분</span>
              </div>
              <div class="route-endpoint">
                <time>{{ plan.finish }}</time
                ><span class="endpoint-dot" aria-hidden="true"></span
                ><span>도착 · {{ name(plan.destination) }}</span>
              </div>
            </div>
            <p v-if="plan" class="estimate-note">
              이동 시간은 직선거리 × 1.3, 도보 시속 4km 기준 예상치예요.
            </p>
            <details v-if="!owner && aiExplanation" class="ai-explanation">
              <summary>AI 일정 구성 근거 보기</summary>
              <p>{{ aiExplanation }}</p>
            </details>
          </div>
          <details class="schedule-settings" :class="{ 'read-only': !owner }">
            <summary>
              <span
                ><strong>{{ owner ? '일정 설정' : '일정 요약' }}</strong
                ><small>{{ settingsSummary }}</small></span
              >
              <span class="settings-toggle-label" aria-hidden="true"
                ><span class="when-closed">{{ owner ? '설정 열기' : '자세히' }} ▾</span
                ><span class="when-open">닫기 ▴</span></span
              >
            </summary>
            <div v-if="owner" class="settings">
              <label
                >일정 이름<input
                  v-model="draft.name"
                  maxlength="100"
                  required
                  @invalid="openSettings"
              /></label>
              <label
                >시작 시각<input type="time" v-model="draft.start" required @invalid="openSettings"
              /></label>
              <label
                >활동 종료 시각<input
                  type="time"
                  v-model="draft.end"
                  required
                  @invalid="openSettings"
              /></label>
              <label
                v-for="[key, label] in [
                  ['origin', '출발지'],
                  ['destination', '도착지'],
                ]"
                :key="key"
                >{{ label
                }}<select :value="draft[key] ?? ''" @change="draft[key] = $event.target.value">
                  <option value="">지정 안 함</option>
                  <option v-for="p in [...byId.values()]" :key="p.id" :value="p.id">
                    {{ p.name }}
                  </option>
                </select></label
              >
            </div>
            <div v-else class="settings-readout">
              <h3>{{ plan.name }}</h3>
              <p>{{ settingsSummary }}</p>
            </div>
          </details>
          <div v-if="owner" class="stage-body save-actions">
            <p class="save-hint">
              {{
                sharedState === 'final'
                  ? '초안을 공유하면 다시 의논 단계로 돌아가요.'
                  : '동행인과 합의한 후 최종 일정을 저장해 주세요.'
              }}
            </p>
            <div class="save-buttons">
              <button
                type="button"
                class="share-draft"
                aria-label="의논용 초안 공유하기"
                :disabled="pending || !plan || !draft.name.trim()"
                @click="save(false)"
              >
                초안 공유
              </button>
              <button class="primary" :disabled="pending || !plan || !draft.name.trim()">
                {{ saving ? '저장 중…' : '최종 여행 플래너 저장하기' }}
              </button>
            </div>
            <p v-if="message" class="save-message" role="status">{{ message }}</p>
          </div>
        </section>
      </fieldset>
    </form>
  </section>
</template>
<style scoped>
fieldset {
  padding: 0;
  border: 0;
  min-width: 0;
}
.schedule-error {
  color: #a22d40;
  margin-bottom: 10px;
}
.pending-route {
  color: var(--ink-muted);
}
.schedule .ai-controls {
  padding: 12px 15px;
  margin-bottom: 12px;
}
.schedule .stage-heading {
  margin-bottom: 9px;
  gap: 6px;
}
.ai-bar {
  display: flex;
  align-items: center;
  flex-wrap: nowrap;
  gap: 10px;
  min-width: 0;
}
.ai-options {
  display: flex;
  align-items: center;
  flex-wrap: wrap;
  gap: 8px;
  min-width: 0;
}
.mode-switch {
  display: inline-flex;
  flex-wrap: wrap;
  gap: 3px;
  border: 1px solid var(--color-border);
  background: #f3f6fa;
  padding: 3px;
  border-radius: 10px;
  max-width: 100%;
}
.mode-switch button {
  border: 0;
  background: transparent;
  color: var(--ink-muted);
  border-radius: 7px;
  padding: 6px 9px;
  font-size: 0.81rem;
  font-weight: 650;
  white-space: nowrap;
}
.mode-switch button[aria-pressed='true'] {
  background: white;
  color: var(--color-primary);
  box-shadow: 0 1px 4px #17325b1a;
}
.option-toggle,
.edit-toggle {
  border: 1px solid var(--color-border);
  color: var(--color-primary);
  background: white;
  padding: 7px 9px;
  border-radius: 8px;
  font-size: 0.78rem;
  font-weight: 650;
  white-space: nowrap;
}
.has-request {
  color: #3b6e5c;
}
.ai-controls .generate.primary {
  width: auto;
  margin: 0 0 0 auto;
  flex: 0 0 auto;
  min-height: 36px;
  padding: 8px 13px;
  font-size: 0.83rem;
  white-space: nowrap;
}
.preference {
  display: grid;
  gap: 5px;
  padding-top: 10px;
  margin-top: 10px;
  border-top: 1px solid var(--color-border);
  color: var(--ink-muted);
  font-size: 0.8rem;
}
.preference textarea {
  width: 100%;
  min-height: 36px;
  max-height: 110px;
  field-sizing: content;
  resize: vertical;
  border: 1px solid var(--color-border);
  border-radius: 8px;
  padding: 7px 9px;
  background: white;
  color: var(--color-text);
  font: inherit;
}
.ai-explanation {
  color: var(--ink-muted);
  font-size: 0.8rem;
  margin-top: 8px;
}
.ai-explanation summary {
  cursor: pointer;
  color: var(--color-primary);
}
.ai-explanation p {
  margin-top: 6px;
  white-space: pre-wrap;
}
.timetable-card {
  overflow: hidden;
}
.timetable-content {
  padding-bottom: 13px;
}
.summary-strip {
  display: flex;
  flex-wrap: wrap;
  gap: 6px;
  margin-bottom: 12px;
}
.summary-strip > span {
  display: inline-flex;
  align-items: baseline;
  gap: 4px;
  background: #f0f5fa;
  border-radius: 999px;
  font-size: 0.78rem;
  color: var(--ink-muted);
  padding: 4px 9px;
  font-variant-numeric: tabular-nums;
}
.summary-strip b {
  color: var(--color-primary);
  font-weight: 700;
}
.summary-strip .over {
  background: #fceddd;
  color: #92521c;
  font-weight: 700;
}
.schedule-timeline,
.final-leg {
  --stamp: 72px;
  --track: 24px;
}
.schedule-timeline {
  list-style: none;
  padding: 0;
  margin: 0;
}
.schedule-timeline li {
  display: block;
  padding: 0;
  position: relative;
  min-width: 0;
}
.date-divider {
  background: #f5f8fc;
  color: var(--color-primary);
  font-size: 0.8rem;
  font-weight: 700;
  border-radius: 7px;
  margin: 12px 0 8px;
  padding: 5px 10px;
}
.station,
.travel-leg,
.route-endpoint {
  display: grid;
  grid-template-columns: var(--stamp) var(--track) minmax(0, 1fr);
}
.station {
  align-items: stretch;
}
.stamp {
  display: flex;
  flex-direction: column;
  justify-content: space-between;
  text-align: right;
  padding: 8px 3px 8px 0;
  gap: 12px;
  font-variant-numeric: tabular-nums;
}
.stamp > div {
  display: grid;
  justify-items: end;
  line-height: 1.2;
}
.stamp strong {
  color: var(--color-primary);
  font-size: 1.14rem;
  font-weight: 750;
}
.stamp span {
  font-size: 0.88rem;
  font-weight: 650;
}
.stamp small {
  font-size: 0.68rem;
  color: var(--ink-muted);
}
.station-track {
  position: relative;
  display: flex;
  flex-direction: column;
  justify-content: space-between;
  align-items: center;
  padding: 13px 0;
}
.station-track::before,
.leg-line::before {
  content: '';
  position: absolute;
  left: 50%;
  transform: translateX(-50%);
  width: 2px;
  background: #89a9ce;
  top: 0;
  bottom: 0;
}
.station-track span {
  z-index: 1;
  background: var(--color-primary);
  border: 2px solid white;
  box-shadow: 0 0 0 2px #adc2dc;
  width: 10px;
  height: 10px;
  border-radius: 50%;
}
.station-track span:last-child {
  background: white;
  box-shadow: 0 0 0 2px #89a9ce;
  width: 8px;
  height: 8px;
}
.station-body {
  min-width: 0;
  padding: 10px;
  border: 1px solid var(--color-border);
  border-radius: 11px;
  background: white;
  align-self: stretch;
}
.stop {
  display: flex;
  align-items: center;
  gap: 10px;
  min-width: 0;
}
.stop-image {
  width: 74px;
  height: 64px;
  flex: 0 0 74px;
  border-radius: 8px;
}
.stop-info {
  flex: 1;
  min-width: 0;
}
.stop h3 {
  font-size: 1rem;
  font-weight: 750;
  line-height: 1.35;
  overflow-wrap: anywhere;
}
.stop-info small {
  color: var(--ink-muted);
  font-size: 0.78rem;
}
.ai-tag {
  display: inline-block;
  background: #edf3fb;
  color: #315b89;
  border-radius: 5px;
  padding: 2px 5px;
  font-size: 0.66rem;
  font-weight: 650;
  white-space: nowrap;
  vertical-align: middle;
}
.edit-toggle {
  align-self: center;
  flex: 0 0 64px;
  inline-size: 64px;
  min-height: 36px;
  padding-inline: 5px;
  text-align: center;
}
.edit-toggle[aria-expanded='true'],
.edit-toggle:hover,
.option-toggle:hover {
  background: var(--sky);
  border-color: var(--color-border-hover);
}
.note-preview {
  font-size: 0.78rem;
  color: var(--ink-muted);
  margin-top: 6px;
  margin-left: 84px;
  overflow-wrap: anywhere;
  white-space: pre-wrap;
}
.travel-leg {
  min-height: 30px;
  align-items: center;
}
.leg-line {
  align-self: stretch;
  position: relative;
}
.leg-line::before {
  background: none;
  border-left: 2px dashed #adc2dc;
}
.leg-caption {
  color: var(--ink-muted);
  font-size: 0.76rem;
  padding: 4px 0;
}
.route-endpoint {
  align-items: center;
  min-height: 27px;
  font-size: 0.78rem;
  color: var(--ink-muted);
}
.route-endpoint time {
  text-align: right;
  padding-right: 3px;
  color: var(--color-primary);
  font-weight: 700;
  font-variant-numeric: tabular-nums;
}
.endpoint-dot {
  justify-self: center;
  width: 8px;
  height: 8px;
  border-radius: 50%;
  border: 2px solid var(--color-primary);
}
.schedule-timeline li + li:not(:has(.travel-leg, .date-divider)) {
  padding-top: 6px;
}
.estimate-note {
  font-size: 0.74rem;
  color: var(--ink-muted);
  margin-top: 12px;
}
.stop-edits {
  border-top: 1px solid var(--color-border);
  margin-top: 10px;
  padding-top: 9px;
}
.edits {
  display: flex;
  flex-wrap: wrap;
  align-items: flex-end;
  gap: 8px;
}
.edits label,
.visit-note,
.settings label {
  display: grid;
  gap: 4px;
  color: var(--ink-muted);
  font-size: 0.78rem;
  min-width: 0;
}
.edits input[type='number'] {
  width: 78px;
}
.edits input[type='date'] {
  width: min(100%, 155px);
}
.order-actions {
  display: flex;
  flex-wrap: wrap;
  gap: 5px;
}
.order-actions button {
  padding: 6px 8px;
  color: var(--color-primary);
  border: 1px solid var(--color-border);
  border-radius: 7px;
  background: var(--sky);
  font-size: 0.75rem;
}
.order-actions button:disabled {
  opacity: 0.45;
}
.visit-note {
  margin-top: 8px;
}
.visit-note input {
  width: 100%;
  min-width: 0;
}
.schedule-settings {
  border-top: 1px solid var(--color-border);
  background: #fafbfd;
}
.schedule-settings summary {
  list-style: none;
  display: flex;
  justify-content: space-between;
  align-items: center;
  gap: 10px;
  padding: 11px 18px;
  cursor: pointer;
}
.schedule-settings summary::-webkit-details-marker {
  display: none;
}
.schedule-settings summary > span:first-child {
  display: grid;
  gap: 1px;
  min-width: 0;
}
.schedule-settings strong {
  color: var(--color-primary);
  font-weight: 700;
  font-size: 0.87rem;
}
.schedule-settings small {
  color: var(--ink-muted);
  font-size: 0.77rem;
}
.settings-toggle-label {
  white-space: nowrap;
  color: var(--color-primary);
  font-size: 0.77rem;
  font-weight: 650;
}
.schedule-settings:not([open]) .when-open,
.schedule-settings[open] .when-closed {
  display: none;
}
.settings {
  display: grid;
  grid-template-columns: repeat(2, minmax(0, 1fr));
  gap: 9px;
  padding: 0 18px 14px;
}
.settings label:first-child {
  grid-column: 1/-1;
}
.settings :is(input, select) {
  width: 100%;
  min-width: 0;
}
.settings-readout {
  padding: 0 18px 14px;
  font-size: 0.8rem;
}
.schedule .save-actions {
  border-top: 1px solid var(--color-border);
  background: #f0f5fa;
  display: grid;
  grid-template-columns: minmax(0, 1fr) auto;
  align-items: center;
  gap: 8px 12px;
  padding-block: 11px;
}
.save-hint {
  color: var(--ink-muted);
  font-size: 0.76rem;
  min-width: 0;
}
.save-buttons {
  display: flex;
  flex-wrap: nowrap;
  align-items: stretch;
  justify-content: flex-end;
  justify-self: end;
  gap: 10px;
  max-width: 100%;
  min-width: 0;
}
.save-actions .save-buttons :is(.share-draft, .primary) {
  display: inline-flex;
  align-items: center;
  justify-content: center;
  align-self: stretch;
  min-height: 40px;
  height: auto;
  box-sizing: border-box;
  border: 1px solid transparent;
  flex: 0 0 auto;
  width: auto;
  margin: 0;
  padding: 8px 12px;
  font-size: 0.8rem;
  line-height: 1.25;
  white-space: nowrap;
  border-radius: 9px;
  font-weight: 700;
}
.save-actions .save-buttons .share-draft {
  border-color: var(--color-border-hover);
  color: var(--color-primary);
  background: white;
}
.share-draft:disabled {
  opacity: 0.55;
  cursor: not-allowed;
}
.save-message {
  grid-column: 1 / -1;
  font-size: 0.8rem;
  color: var(--stamp-green);
}
.shared-status {
  padding: 8px 12px;
  background: var(--sky);
  border-radius: 9px;
  margin-bottom: 10px;
  font-weight: 650;
  font-size: 0.82rem;
  color: var(--color-primary);
}
.stops-move {
  transition: transform 0.25s;
}
.stops-enter-active {
  transition:
    opacity 0.2s var(--delay),
    transform 0.2s var(--delay);
}
.stops-enter-from {
  opacity: 0;
  transform: translateY(6px);
}
@media (prefers-reduced-motion: reduce) {
  .stops-move,
  .stops-enter-active {
    transition: none;
  }
}
@container (max-width: 580px) {
  .ai-bar {
    gap: 6px;
  }
  .schedule-timeline,
  .final-leg {
    --stamp: 58px;
    --track: 18px;
  }
  .station-body {
    padding: 8px;
  }
  .stop-image {
    width: 56px;
    height: 54px;
    flex-basis: 56px;
  }
  .note-preview {
    margin-left: 0;
  }
  .stop {
    gap: 7px;
  }
  .stop h3 {
    font-size: 0.94rem;
  }
  .stamp strong {
    font-size: 1rem;
  }
}
/* Keep both save actions together even if the helper text needs its own line. */
@container (max-width: 470px) {
  .ai-bar {
    flex-wrap: wrap;
  }
  .ai-options {
    gap: 6px;
  }
  .schedule .save-actions {
    grid-template-columns: minmax(0, 1fr);
  }
}
@container (max-width: 350px) {
  .stop {
    gap: 5px;
  }
  .stop-image {
    width: 44px;
    height: 44px;
    flex-basis: 44px;
  }
  .edit-toggle {
    flex-basis: 58px;
    inline-size: 58px;
  }
  .settings {
    grid-template-columns: 1fr;
  }
  .save-actions .save-buttons :is(.share-draft, .primary) {
    padding-inline: 8px;
    font-size: 0.75rem;
  }
  .save-actions .save-buttons .primary {
    flex: 0 1 auto;
    min-width: 0;
    white-space: normal;
  }
}
</style>
