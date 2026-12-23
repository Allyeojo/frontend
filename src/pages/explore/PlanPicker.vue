<script setup>
import { computed, ref, nextTick, watch, onBeforeUnmount, onMounted } from 'vue'
import { useRoute } from 'vue-router'
import { useExploreSchedule } from './useExploreSchedule'
import { areaFromRegion } from '@/services/attractionAdapter'
import { roomRegionName } from '@/config/places'
import CourseProposal from '../planner/CourseProposal.vue'
import EventPeriodNotice from './EventPeriodNotice.vue'
import { isEvent } from './eventPeriod'
defineProps({ eventDetails: Object, tripPeriod: Object, visitDate: String })
const emit = defineEmits(['message', 'hover', 'select', 'switch', 'continue'])
const {
  plans,
  selected,
  loadSaved,
  days,
  index,
  places,
  region: selectedRegion,
  contains,
  saving,
  saveCopy,
  fixed,
  undo,
  choose,
  add,
  addForDate,
  remove,
  move,
  optimize,
  setStartDate,
  addDay,
  deleteDay,
  restore,
} = useExploreSchedule((text) => emit('message', text))
const route = useRoute()
onMounted(async () => {
  const id = route.query.planId
  await loadSaved(id)
  if (!id) return
  const target = plans.value.find((item) => item.plan.id === id)
  if (!target) {
    emit('message', '저장한 일정을 찾지 못했어요.')
    return
  }
  selected.value = target
  const day = Number(route.query.day)
  if (Number.isInteger(day) && day >= 0 && day < target.days.length) choose(day)
  emit('switch')
})
const proposal = ref(null),
  tabs = ref(null),
  stops = ref(null)
const label = (id) => roomRegionName({ region: id, areaCode: areaFromRegion(id) })
const color = computed(() => ['--color-primary', '--stamp-green', '--stamp-red'][index.value % 3])
async function focusDay() {
  await nextTick()
  tabs.value?.querySelector('[aria-pressed=true]')?.focus()
}
async function changeDay(action) {
  if (await action()) focusDay()
}
const drag = ref(null)
const announcement = ref('')
let frame
function cancelDrag() {
  cancelAnimationFrame(frame)
  drag.value = null
}
onBeforeUnmount(cancelDrag)
watch(places, cancelDrag)
function trackDrag() {
  const d = drag.value
  const box = scrollBox()
  if (!d || !box) return
  const bounds = box.getBoundingClientRect()
  if (d.y < bounds.top + 22) box.scrollTop -= 6
  if (d.y > bounds.bottom - 22) box.scrollTop += 6
  const rows = [...box.querySelectorAll('.stop')]
  d.to = rows.findIndex((row) => d.y < row.getBoundingClientRect().bottom)
  if (d.to < 0) d.to = rows.length - 1
  frame = requestAnimationFrame(trackDrag)
}
function startDrag(e, from) {
  if (drag.value || e.button !== 0 || !e.isPrimary) return
  e.currentTarget.setPointerCapture(e.pointerId)
  drag.value = { pointer: e.pointerId, from, to: from, y: e.clientY, moving: false }
}
function scrollBox() {
  const list = stops.value?.querySelector('ol')
  return list && list.scrollHeight > list.clientHeight ? list : stops.value
}
function dragMove(e) {
  const d = drag.value
  if (d?.pointer !== e.pointerId || (!d.moving && Math.abs(e.clientY - d.y) < 5)) return
  d.y = e.clientY
  if (!d.moving) {
    d.moving = true
    trackDrag()
  }
}
async function reorder(from, to) {
  if (from === to || !places.value[to]) return
  const name = places.value[from].name
  if (await move(from, to - from)) {
    announcement.value = name + ' · ' + (to + 1) + '번째로 이동'
    await nextTick()
    stops.value?.querySelectorAll('.handle')[to]?.focus({ preventScroll: true })
  }
}
function endDrag(e) {
  if (drag.value?.pointer !== e.pointerId) return
  dragMove(e)
  if (!drag.value.moving) return cancelDrag()
  cancelAnimationFrame(frame)
  trackDrag()
  const { from, to } = drag.value
  const bounds = scrollBox().getBoundingClientRect()
  cancelDrag()
  if (
    e.clientX >= bounds.left &&
    e.clientX <= bounds.right &&
    e.clientY >= bounds.top &&
    e.clientY <= bounds.bottom
  )
    reorder(from, to)
}
function propose() {
  const startDate = days.value[0].date
  const period = startDate ? startDate + ' ~ ' + days.value.at(-1).date : '날짜 미정'
  const summary =
    '내 일정' + ' · Day ' + (index.value + 1) + ' / ' + days.value.length + '일 · ' + period
  proposal.value = {
    places: places.value.slice(),
    region: { id: selectedRegion.value, label: label(selectedRegion.value) },
    startDate,
    duration: days.value.length,
    summary,
  }
}
watch([index, () => days.value.length], () => emit('switch'))
const scheduledIds = computed(() => days.value.flatMap((day) => day.places.map((p) => p.id)))
const dates = computed(() => days.value.map((day) => day.date))
defineExpose({
  propose,
  add,
  addForDate,
  contains,
  scheduledIds,
  saving,
  selectedRegion,
  places,
  index,
  color,
  setStartDate,
  dates,
})
</script>
<template>
  <section class="itinerary" :style="{ '--day': 'var(' + color + ')' }">
    <div class="itinerary-header">
      <div v-if="selected" class="editing-plan">
        <RouterLink :to="{ name: 'my-trip-detail', params: { id: selected.plan.id } }"
          >← {{ selected.plan.name }}</RouterLink
        >
        <small>{{ saving ? '저장 중…' : '변경 시 자동 저장' }}</small>
      </div>
      <div v-if="selected?.conflict">
        <p role="status">기존 일정이 바뀌었어요. 편집 내용을 새 일정으로 저장할 수 있어요.</p>
        <button type="button" :disabled="saving" @click="saveCopy">새 일정으로 저장</button>
      </div>
      <div class="row">
        <div class="tabs" ref="tabs" role="group" aria-label="일차 선택">
          <button
            v-for="(_, i) in days"
            :key="i"
            :aria-pressed="index === i"
            :title="index === i ? visitDate || days[i].date : days[i].date"
            :disabled="saving"
            @click="choose(i)"
          >
            Day {{ i + 1 }}
          </button>
        </div>
        <button :disabled="saving || days.length >= 14" @click="changeDay(addDay)">
          ＋ Day 추가
        </button>
      </div>
      <!-- <div class="row">
        <strong>내 일정</strong><span>{{ visitDate || days[index].date || '날짜 미정' }}</span>
        <span>{{ places.length }}곳</span>
        <button class="end" v-if="days.length > 1" :disabled="saving" @click="changeDay(deleteDay)">
          Day 삭제
        </button>
      </div> -->
    </div>
    <div ref="stops" class="itinerary-stops">
      <span class="announcement" role="status">{{ announcement }}</span>
      <ol v-if="places.length">
        <li
          class="stop"
          :class="{
            dragging: drag?.from === i,
            before: drag?.to === i && drag.from > i,
            after: drag?.to === i && drag.from < i,
          }"
          v-for="(p, i) in places"
          :key="p.id"
          @mouseenter="emit('hover', p.id)"
          @mouseleave="emit('hover', '')"
        >
          <button
            class="handle"
            type="button"
            :aria-label="p.name + ' 순서 변경'"
            title="드래그하거나 위아래 방향키로 순서 변경"
            :disabled="saving || places.length < 2"
            @pointerdown="startDrag($event, i)"
            @pointermove="dragMove"
            @pointerup="endDrag"
            @lostpointercapture="cancelDrag"
            @pointercancel="cancelDrag"
            @keydown.up.prevent="reorder(i, i - 1)"
            @keydown.down.prevent="reorder(i, i + 1)"
            @keydown.esc="cancelDrag"
          >
            <svg width="14" height="20" viewBox="0 0 14 20" fill="currentColor" aria-hidden="true">
              <circle
                v-for="n in 6"
                :key="n"
                :cx="n % 2 ? 4 : 10"
                :cy="4 + Math.floor((n - 1) / 2) * 6"
                r="1.65"
              />
            </svg>
          </button>
          <b>{{ i + 1 }}</b>
          <button class="place" :disabled="p.missing" @click="emit('select', p)">
            {{ p.name }}
            <EventPeriodNotice
              v-if="isEvent(p)"
              :details="eventDetails?.[p.id]"
              :trip="tripPeriod"
              :day="visitDate"
            />
          </button>
          <button :aria-label="p.name + ' 삭제'" :disabled="saving" @click="remove(p.id)">×</button>
        </li>
      </ol>
      <small v-else>검색 결과에서 여행지를 추가해 보세요.</small>
      <div v-if="places.length >= 3" class="row actions">
        <label><input v-model="fixed" type="checkbox" /> 첫 장소 고정</label>
        <button :disabled="saving" @click="optimize">거리 기준 정렬</button>
        <button v-if="undo" :disabled="saving" @click="restore">되돌리기</button>
      </div>
      <div v-if="places.length" class="schedule-actions">
        <div>
          <strong>이 계획을 어디에 사용할까요?</strong>
          <small>여행담에 후보로 제안하거나 내 개인 일정으로 저장할 수 있어요.</small>
        </div>
        <div class="choice-buttons">
          <button
            v-if="!selected"
            type="button"
            :disabled="saving"
            @click="emit('continue', { region: selectedRegion, days, index })"
          >
            내 일정에 저장
          </button>
          <button class="send" :disabled="saving || places.some((p) => p.missing)" @click="propose">
            여행담에 제안
          </button>
        </div>
      </div>
    </div>
    <CourseProposal v-if="proposal" v-bind="proposal" @close="proposal = null" />
  </section>
</template>
<style scoped>
.editing-plan {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: var(--space-3);
  padding: var(--space-3);
  background: var(--sky);
  color: var(--color-primary);
}
.editing-plan a {
  font-weight: 700;
  overflow-wrap: anywhere;
}
.editing-plan small {
  white-space: nowrap;
}

.itinerary {
  display: flex;
  flex-direction: column;
  max-height: 62%;
  min-height: 0;
  background: white;
  font-size: 0.84rem;
}
.schedule-actions {
  display: grid;
  gap: 10px;
  margin-top: 12px;
  padding-top: 12px;
  border-top: 1px solid var(--color-border);
}
.schedule-actions > div:first-child {
  display: grid;
  gap: 3px;
}
.schedule-actions small {
  color: var(--ink-muted);
  line-height: 1.45;
}
.choice-buttons {
  display: grid;
  grid-template-columns: repeat(2, minmax(0, 1fr));
  gap: 8px;
}
.choice-buttons button {
  min-height: 44px;
  padding: 9px 12px;
  border-radius: 10px;
  font-weight: 700;
}
.choice-buttons button:not(.send) {
  border: 1px solid var(--color-primary);
  background: var(--color-background);
  color: var(--color-primary);
}
.choice-buttons button:disabled {
  opacity: 0.55;
}
@container (max-width: 420px) {
  .choice-buttons {
    grid-template-columns: 1fr;
  }
}
.itinerary-header,
.itinerary-stops {
  display: grid;
  gap: 12px;
  grid-template-columns: minmax(0, 1fr);
}
.itinerary-header {
  position: sticky;
  top: 0;
  z-index: 3;
  padding: 9px 18px;
  gap: 6px;
  background: transparent;
  border-bottom: 1px solid var(--color-border);
}
.itinerary-stops {
  gap: 8px;
  padding: 10px 18px 14px;
  overflow-y: auto;
  overscroll-behavior: contain;
  min-height: 0;
  scrollbar-width: thin;
}
select,
input[type='date'],
button {
  border-radius: 12px;
  border: 1px solid var(--color-border);
  background: var(--paper);
  padding: 8px;
  color: var(--color-primary);
  font: inherit;
  min-width: 0;
}
button {
  font-weight: 650;
  white-space: nowrap;
}
button:hover:not(:disabled) {
  background: var(--sky);
}
button:disabled {
  opacity: 0.42;
  cursor: default;
}
.row,
.tabs,
.stop,
label {
  display: flex;
  align-items: center;
  gap: 7px;
}
.tabs {
  overflow: auto;
  min-width: 0;
}
.start-date input {
  flex: 1;
}
.tabs button,
.row > button {
  flex: none;
}
.tabs button {
  border-radius: 24px;
  padding: 9px 14px;
}
.tabs [aria-pressed='true'],
.stop b,
.send {
  background: var(--color-primary);
  color: var(--paper);
  border-color: var(--color-primary);
}
.itinerary .send:hover,
.tabs [aria-pressed='true']:hover {
  background: var(--color-primary);
}
.end {
  margin-left: auto;
}
ol {
  padding: 0;
  margin: 0;
}
.stop {
  gap: 3px;
  position: relative;
}
.stop:not(:last-child)::before {
  content: '';
  position: absolute;
  left: 45px;
  top: 50%;
  height: 100%;
  border-left: 1px dashed var(--color-border);
}
.stop b {
  position: relative;
  border-radius: 50%;
  flex: none;
  width: 25px;
  line-height: 25px;
  text-align: center;
}
.stop button,
.end {
  border: 0;
  background: none;
}
.stop button {
  padding-block: 5px;
  font-size: 1rem;
  min-width: 30px;
}
.stop .place {
  font-size: 0.9rem;
  flex: 1;
  text-align: left;
  white-space: normal;
  overflow-wrap: anywhere;
}
.actions {
  flex-wrap: wrap;
  font-size: 0.8rem;
}
@media (min-width: 721px) and (min-height: 640px) {
  .itinerary-stops {
    display: flex;
    flex-direction: column;
  }
  .itinerary-stops > :not(ol) {
    flex: none;
  }
  .itinerary-stops ol {
    overflow-y: auto;
    scrollbar-width: thin;
    overscroll-behavior: contain;
  }
  .itinerary-header button,
  .actions button {
    padding-block: 5px;
  }
}
small,
span,
.end {
  color: var(--ink-muted);
}

.stop .handle {
  cursor: grab;
  touch-action: none;
  user-select: none;
  display: grid;
  place-items: center;
  color: var(--ink-muted);
  padding: 6px 0;
  width: 30px;
}
.stop .handle:active {
  cursor: grabbing;
}
.stop .place {
  min-width: 0;
}
.stop.dragging {
  background: var(--sky);
  border-radius: 6px;
}
.stop.before {
  box-shadow: 0 -2px var(--day);
}
.stop.after {
  box-shadow: 0 2px var(--day);
}
.announcement {
  position: absolute;
  clip-path: inset(50%);
  width: 1px;
  height: 1px;
  overflow: hidden;
}
@media (max-width: 720px), (max-height: 730px) {
  .itinerary-header {
    padding: 6px 12px;
    gap: 4px;
  }
  .itinerary-header button {
    padding: 5px 7px;
  }
  .itinerary-stops {
    padding: 6px 12px 10px;
    gap: 6px;
  }
}
</style>
