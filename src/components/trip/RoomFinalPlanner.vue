<script setup>
import DayLeaflet from './DayLeaflet.vue'
import { computed, nextTick, ref, onMounted, onBeforeUnmount } from 'vue'
import { travelApi } from '@/services/travelApi'
import { roomRegionName } from '@/config/places'

const props = defineProps({ room: Object })
const emit = defineEmits(['edit'])
const plan = ref(null),
  loading = ref(true),
  error = ref(''),
  selectedDay = ref(0)
const path = '/rooms/' + encodeURIComponent(props.room.id) + '/plan'
const catalog = computed(
  () => new Map([...props.room.places, ...(plan.value?.places || [])].map((p) => [p.id, p])),
)
const place = (id) => catalog.value.get(id) || { id, name: id, category: '관광지' }
const isAdopted = (id) => props.room.confirmedIds.includes(id)
const days = computed(() => {
  if (!plan.value) return []
  const { startDate, endDate, timetable } = plan.value
  const groups = new Map()
  if (startDate && endDate) {
    const current = new Date(startDate + 'T00:00:00Z'),
      end = new Date(endDate + 'T00:00:00Z')
    while (current <= end && groups.size < 366) {
      groups.set(current.toISOString().slice(0, 10), [])
      current.setUTCDate(current.getUTCDate() + 1)
    }
  }
  for (const stop of timetable) {
    const date = stop.date || startDate || '날짜 미정'
    if (!groups.has(date)) groups.set(date, [])
    groups.get(date).push(stop)
  }
  if (!groups.size) groups.set(startDate || '날짜 미정', [])
  return [...groups].map(([date, stops]) => ({ date, stops }))
})
const failedPhotos = ref(new Set())
const brochure = ref(null)
const printing = ref(false)
const expanded = ref(false)
const currentDay = computed(() => days.value[selectedDay.value])
const viewer = ref(null),
  preview = ref(null)
function turnTo(day) {
  selectedDay.value = day
}
async function openBook() {
  expanded.value = true
  await nextTick()
  viewer.value?.showModal()
}
function closeBook() {
  viewer.value?.close()
  expanded.value = false
  preview.value?.focus({ preventScroll: true })
}
function editBook() {
  closeBook()
  emit('edit')
}
function photo(id) {
  const url = place(id).image || ''
  const src =
    /^https:\/\//i.test(url) || /^\/images\/[\w-]+\.(?:jpe?g|png|webp|avif)$/i.test(url)
      ? url
      : /^http:\/\/tong\.visitkorea\.or\.kr\//i.test(url)
        ? url.replace(/^http:/i, 'https:')
        : ''
  return src && !failedPhotos.value.has(src) ? src : ''
}
function failPhoto(src) {
  if (src) failedPhotos.value.add(src)
}
const sheets = computed(() =>
  days.value.map((d, index) => ({
    title: plan.value.name,
    day: String(index + 1).padStart(2, '0'),
    date: dateLabel(d.date),
    period: props.room.travelDate || d.date,
    people: props.room.memberCount,
    region: roomRegionName(props.room),
    stops: d.stops.map((stop, order) => ({
      ...stop,
      order,
      name: place(stop.placeId).name,
      category: place(stop.placeId).category,
      address: place(stop.placeId).address || place(stop.placeId).addr1,
      src: photo(stop.placeId),
    })),
  })),
)
const firstScheduled = computed(() => days.value.findIndex((d) => d.stops.length))
const lastScheduled = computed(() => days.value.findLastIndex((d) => d.stops.length))
function dayStart(d, index) {
  return index === firstScheduled.value && plan.value.origin
    ? plan.value.start
    : d.stops[0]?.arrival
}
function dayFinish(d, index) {
  return index === lastScheduled.value && plan.value.destination
    ? plan.value.finish
    : d.stops.at(-1)?.departure
}
function travelMinutes(d, index) {
  return (
    d.stops.reduce((sum, stop) => sum + (stop.travelMinutes || 0), 0) +
    (index === lastScheduled.value ? plan.value.finalTravelMinutes || 0 : 0)
  )
}
const dateLabel = (d) =>
  d === '날짜 미정'
    ? d
    : new Date(d + 'T00:00:00Z').toLocaleDateString('ko-KR', {
        month: 'long',
        day: 'numeric',
        weekday: 'short',
        timeZone: 'UTC',
      })
let request, timer
async function load() {
  if (request) return
  const controller = (request = new AbortController())
  try {
    const result = await travelApi.request(path, 'GET', undefined, controller.signal)
    if (controller.signal.aborted) return
    plan.value = result.plan?.finalized === false ? null : result.plan
    selectedDay.value = Math.min(selectedDay.value, Math.max(0, days.value.length - 1))
    error.value = ''
  } catch (e) {
    if (!controller.signal.aborted) error.value = e.message
  } finally {
    if (request === controller) request = null
    if (!controller.signal.aborted) loading.value = false
  }
}
async function printPlanner() {
  if (printing.value) return
  printing.value = true
  try {
    // All day sheets are printed, including the ones hidden on screen. Give
    // their real destination images a chance to finish loading before print.
    await nextTick()
    const images = [...(brochure.value?.querySelectorAll?.('img') || [])]
    if (images.length) {
      let timeout
      try {
        await Promise.race([
          Promise.allSettled(images.map((img) => img.decode())),
          new Promise((resolve) => {
            timeout = setTimeout(resolve, 2500)
          }),
        ])
      } finally {
        clearTimeout(timeout)
      }
    }
    window.print()
  } finally {
    printing.value = false
  }
}
onMounted(() => {
  load()
  timer = setInterval(() => {
    if (!document.hidden) load()
  }, 5000)
})
onBeforeUnmount(() => {
  clearInterval(timer)
  request?.abort()
})
</script>

<template>
  <section class="final-planner">
    <p v-if="loading" role="status" class="stage-card stage-body">여행 플래너를 불러오는 중…</p>
    <p v-if="error" role="alert" class="stage-card stage-body">
      {{ error }} <button @click="load">다시 시도</button>
    </p>
    <div v-if="!loading && !plan && !error" class="stage-card stage-body">
      아직 최종 저장된 일정이 없어요. <button @click="emit('edit')">일정으로 돌아가기</button>
    </div>
    <template v-if="plan">
      <header class="planner-head">
        <p class="saved-label">
          여행 일정 팜플렛 <span>{{ days.length }}일 · {{ plan.timetable.length }}곳</span>
        </p>
        <div class="planner-actions">
          <button v-if="room.myRole === 'OWNER'" type="button" @click="emit('edit')">
            일정 수정
          </button>
          <button type="button" class="print-button" :disabled="printing" @click="printPlanner">
            {{ printing ? '인쇄 준비 중…' : '인쇄 / PDF 저장' }}
          </button>
        </div>
      </header>
      <div class="planner-paper" ref="brochure">
        <nav v-if="days.length > 1" class="day-tabs" aria-label="날짜별 여행 일정">
          <button
            v-for="(d, i) in days"
            :key="d.date"
            type="button"
            :aria-current="i === selectedDay ? 'true' : undefined"
            @click="turnTo(i)"
          >
            <b>DAY {{ i + 1 }}</b
            ><span>{{ dateLabel(d.date) }}</span>
          </button>
        </nav>
        <button
          v-if="currentDay"
          class="mini"
          ref="preview"
          type="button"
          aria-haspopup="dialog"
          :aria-label="'DAY ' + (selectedDay + 1) + ' ' + plan.name + ' 팜플렛 확대 보기'"
          @click="openBook"
        >
          <DayLeaflet folded :sheet="sheets[selectedDay]" @failed="failPhoto" />
        </button>
        <div class="print-pages">
        <article
          v-for="(d, index) in days"
          :key="d.date"
          class="day-sheet"
          :class="{ 'active-day': index === selectedDay }"
        >
          <DayLeaflet :sheet="sheets[index]" @failed="failPhoto" />
          <dl class="cover-facts">
                <div>
                  <dt>오늘의 여행 시간</dt>
                  <dd>
                    {{
                      d.stops.length
                        ? `${dayStart(d, index)} – ${dayFinish(d, index)}`
                        : '자유 일정'
                    }}
                  </dd>
                </div>
                <div>
                  <dt>방문 장소</dt>
                  <dd>
                    {{ d.stops.length }}곳<span v-if="d.stops.some((s) => !isAdopted(s.placeId))">
                      · AI 추가 {{ d.stops.filter((s) => !isAdopted(s.placeId)).length }}곳</span
                    >
                  </dd>
                </div>
                <div v-if="d.stops.length">
                  <dt>예상 도보 이동</dt>
                  <dd>{{ travelMinutes(d, index) }}분</dd>
                </div>
          </dl>
          <section class="route-section">
            <header class="route-heading">
              <h3>오늘의 여행 동선</h3>
              <p v-if="d.stops.length">방문 순서대로 · 시간은 예상 일정 기준</p>
            </header>
            <template v-if="d.stops.length">
              <div class="route-terminal start-terminal">
                <span class="terminal-dot" aria-hidden="true"></span>
                <div>
                  <span class="terminal-time">{{ dayStart(d, index) }}</span
                  ><span class="terminal-name">{{
                    index === firstScheduled && plan.origin
                      ? '출발 · ' + place(plan.origin).name
                      : '여행 시작'
                  }}</span>
                </div>
              </div>
              <ol class="journey-route">
                <li v-for="(stop, i) in d.stops" :key="stop.placeId" class="route-entry">
                  <div v-if="stop.travelMinutes > 0" class="route-transfer">
                    <span>↓ 예상 도보 {{ stop.travelMinutes }}분</span>
                  </div>
                  <article
                    class="journey-stop"
                    :class="{
                      'photo-right': i % 2 === 1,
                      'no-photo': !photo(stop.placeId),
                      'lead-stop': i === 0,
                    }"
                  >
                    <div class="journey-marker">
                      <span>{{ String(i + 1).padStart(2, '0') }}</span>
                    </div>
                    <figure v-if="photo(stop.placeId)" class="journey-photo">
                      <img
                        :src="photo(stop.placeId)"
                        :alt="place(stop.placeId).name + ' 사진'"
                        :loading="printing || index === selectedDay ? 'eager' : 'lazy'"
                        @error="failPhoto($event.target.getAttribute('src'))"
                      />
                    </figure>
                    <div v-else class="journey-time">
                      <strong>{{ stop.arrival }}</strong>
                      <span>– {{ stop.departure }}</span>
                      <small>체류 {{ stop.stay }}분</small>
                    </div>
                    <div class="journey-copy">
                      <div v-if="photo(stop.placeId)" class="visit-clock">
                        {{ stop.arrival }} – {{ stop.departure }}<span>체류 {{ stop.stay }}분</span>
                      </div>
                      <div class="visit-type">
                        <span>{{ place(stop.placeId).category }}</span>
                        <span v-if="!isAdopted(stop.placeId)" class="ai-added">AI 추천 추가</span>
                      </div>
                      <h3>{{ place(stop.placeId).name }}</h3>
                      <p v-if="place(stop.placeId).reason" class="place-description">
                        {{ place(stop.placeId).reason }}
                      </p>
                      <p v-if="plan.notes?.[stop.placeId]" class="travel-note">
                        <b>메모</b>{{ plan.notes[stop.placeId] }}
                      </p>
                    </div>
                  </article>
                </li>
              </ol>
              <div
                v-if="index === lastScheduled && plan.destination && plan.finalTravelMinutes > 0"
                class="route-transfer"
              >
                <span>↓ 예상 도보 {{ plan.finalTravelMinutes }}분</span>
              </div>
              <div class="route-terminal end-terminal">
                <span class="terminal-dot" aria-hidden="true"></span>
                <div>
                  <span class="terminal-time">{{ dayFinish(d, index) }}</span
                  ><span class="terminal-name">{{
                    index === lastScheduled && plan.destination
                      ? '도착 · ' + place(plan.destination).name
                      : '여행 종료'
                  }}</span>
                </div>
              </div>
            </template>
            <div v-else class="free-day">
              <strong>자유 일정</strong>
              <p>아직 정해진 방문지가 없어요.</p>
            </div>
          </section>
        </article>
        </div>
        <footer class="planner-footer">
          <p v-if="plan.overMinutes" class="overtime">
            활동 종료 목표를 총 {{ plan.overMinutes }}분 초과합니다. 일정 조정을 고려해 주세요.
          </p>
          <details v-if="plan.explanation" class="plan-explanation">
            <summary>AI 일정 구성 근거</summary>
            <p>{{ plan.explanation }}</p>
          </details>
          <p v-if="plan.explanation" class="print-explanation">
            <b>AI 일정 구성 근거</b> · {{ plan.explanation }}
          </p>
          <small
            >{{ plan.estimate }} · 실제 운영시간, 휴무일, 교통 상황은 방문 전에 확인해
            주세요.</small
          >
        </footer>
      </div>
      <dialog
        ref="viewer"
        class="reader"
        aria-label="여행 팜플렛"
        @cancel.prevent="closeBook"
        @click.self="closeBook"
      >
        <div class="reader-body" v-if="expanded && currentDay">
          <div class="book-tools">
            <label class="day-picker"
              >DAY {{ selectedDay + 1 }} ﹀
              <select
                :value="selectedDay"
                aria-label="팜플렛 일차"
                @change="turnTo(Number($event.target.value))"
              >
                <option v-for="(d, i) in days" :key="d.date" :value="i">
                  DAY {{ i + 1 }} · {{ dateLabel(d.date) }}
                </option>
              </select></label
            >
            <button
              v-if="room.myRole === 'OWNER'"
              aria-label="일정 수정"
              title="일정 수정"
              @click="editBook"
            >
              <svg viewBox="0 0 24 24"><path d="M4 20l1-5L17 3l4 4L9 19zM14 6l4 4" /></svg>
            </button>
            <button
              aria-label="인쇄 / PDF 저장"
              title="인쇄 / PDF 저장"
              :disabled="printing"
              @click="printPlanner"
            >
              <svg viewBox="0 0 24 24">
                <path d="M6 8V3h12v5M6 17H2V8h20v9h-4M6 14h12v7H6zM17 11h1" />
              </svg>
            </button>
            <button aria-label="팜플렛 닫기" title="닫기" autofocus @click="closeBook">
              <svg viewBox="0 0 24 24"><path d="M5 5l14 14M5 19L19 5" /></svg>
            </button>
          </div>
          <div class="leaves">
            <div class="spread overview">
              <DayLeaflet reader :sheet="sheets[selectedDay]" @failed="failPhoto" />
            </div>
          </div>
        </div>
      </dialog>
    </template>
  </section>
</template>

<style scoped>
.final-planner {
  display: grid;
  gap: 12px;
  min-width: 0;
  --brochure-paper: color-mix(in srgb, var(--paper) 70%, var(--sky));
  --route-ink: color-mix(in srgb, var(--color-primary) 60%, var(--sky));
  --route-line: color-mix(in srgb, var(--color-primary) 35%, var(--sky));
  --stock: color-mix(in srgb, var(--paper) 82%, var(--sky));
  --tint: color-mix(in srgb, var(--color-primary) 10%, var(--stock));
  --souvenir: url('/images/trip-camera.svg');
  --cafe: url('/images/trip-table.svg');
  --shade: color-mix(in srgb, var(--color-primary) 13%, transparent);
  --lake: color-mix(in srgb, var(--color-border-hover) 70%, var(--sky));
  --grain: url("data:image/svg+xml,%3Csvg xmlns='http://www.w3.org/2000/svg' width='155' height='155'%3E%3Cfilter id='n'%3E%3CfeTurbulence type='fractalNoise' baseFrequency='.8' numOctaves='4' stitchTiles='stitch'/%3E%3CfeColorMatrix type='saturate' values='0'/%3E%3C/filter%3E%3Cpath filter='url(%23n)' opacity='.36' d='M0 0h155v155H0z'/%3E%3C/svg%3E");
}
.planner-head {
  display: flex;
  align-items: center;
  justify-content: space-between;
  flex-wrap: wrap;
  gap: 8px;
}
.saved-label {
  display: flex;
  align-items: center;
  gap: 6px;
  color: var(--ink-muted);
  font-size: 0.82rem;
}
.saved-label span {
  color: var(--color-primary);
  font-weight: 750;
}
.planner-actions {
  display: flex;
  align-items: stretch;
  gap: 8px;
  flex-wrap: wrap;
  margin-left: auto;
}
.planner-actions button {
  min-height: 40px;
  padding: 8px 14px;
  border: 1px solid var(--color-border);
  background: var(--color-background);
  color: var(--color-primary);
  border-radius: 9px;
  font-size: 0.82rem;
  font-weight: 700;
}
.planner-actions .print-button {
  background: var(--color-primary);
  color: var(--color-on-brand);
  border-color: var(--color-primary);
}
.mini {
  display: block;
  width: min(100%, 46rem);
  margin: var(--space-6) auto;
  background: none;
  border: 0;
  padding: 0;
  cursor: zoom-in;
  color: var(--color-primary);
  container-type: inline-size;
  box-shadow: 0 3px 10px var(--shade);
}
.reader {
  margin: auto;
  padding: 0;
  border: 0;
  max-height: none;
  max-width: none;
  overflow: visible;
  width: min(100vw - 8rem, 68rem, (100dvh - 7rem) * 1.34);
  height: auto;
  aspect-ratio: 1.34;
  background: transparent;
  color: var(--paper);
}
.reader::backdrop {
  background: rgb(20 23 23 / 79%);
  backdrop-filter: blur(7px);
}
.reader-body,
.leaves {
  position: absolute;
  inset: 0;
}
.leaves {
  box-shadow: var(--lift);
  color: var(--color-primary);
}
.book-tools {
  position: absolute;
  inset: auto 0 calc(100% + 4px);
  display: flex;
  align-items: center;
  gap: 4px;
}
.reader button,
.day-picker {
  color: inherit;
  background: none;
  border: 0;
  cursor: pointer;
  display: grid;
  place-items: center;
  min-width: 42px;
  height: 42px;
  padding: 0;
  border-radius: 50%;
}
.reader button:hover:enabled,
.day-picker:hover {
  background: #ffffff18;
}
.reader button:disabled {
  opacity: 0.24;
  cursor: default;
}
.book-tools svg {
  width: 21px;
  height: 21px;
  fill: none;
  stroke: currentColor;
  stroke-width: 1.5;
  stroke-linejoin: round;
  stroke-linecap: round;
}
.day-picker {
  position: relative;
  margin-right: auto;
  font: 700 0.85rem 'Pretendard', sans-serif;
  border-radius: var(--radius-control);
  padding: 0 0.5rem;
}
.day-picker select {
  position: absolute;
  inset: 0;
  width: 100%;
  opacity: 0;
  cursor: pointer;
}
.day-picker:focus-within {
  outline: 2px solid;
}
.spread {
  position: absolute;
  inset: 0;
  display: grid;
  grid-template-columns: repeat(2, minmax(0, 1fr));
  background: var(--grain), var(--stock);
  isolation: isolate;
}
.spread.overview {
  display: grid;
  grid-template-columns: 100%;
  place-items: center;
  background: var(--stock);
  container-type: size;
  grid-template-rows: 100%;
}
.overview :deep(.leaflet) {
  align-self: center;
  width: min(100%, 134cqh);
}
@media screen {
  .print-pages,
  .planner-footer {
    display: none;
  }
  .final-planner .planner-paper {
    background: none;
    border: 0;
    box-shadow: none;
    overflow: visible;
  }
  .final-planner .day-tabs {
    background: none;
    padding-inline: 0;
    border-bottom: 1px solid var(--color-border);
  }
  :global(html:has(.reader[open])) {
    overflow: hidden;
  }
}
.print-button:disabled {
  opacity: 0.7;
}
.planner-paper {
  overflow: hidden;
  min-width: 0;
  border-radius: 16px;
  border: 1px solid var(--color-border);
  background: var(--brochure-paper);
  box-shadow: var(--rest);
  color: var(--color-text);
}
.day-tabs {
  display: flex;
  gap: 18px;
  overflow-x: auto;
  padding: 0 22px;
  background: var(--color-background);
  scrollbar-width: thin;
}
.day-tabs button {
  display: flex;
  align-items: baseline;
  gap: 7px;
  flex: 0 0 auto;
  padding: 13px 4px 11px;
  border: 0;
  border-bottom: 3px solid transparent;
  border-radius: 0;
  background: transparent;
  color: var(--ink-muted);
  font-size: 0.78rem;
  white-space: nowrap;
}
.day-tabs button b {
  font-weight: 800;
  font-size: 0.83rem;
  letter-spacing: 0.025em;
}
.day-tabs button[aria-current] {
  border-bottom-color: var(--color-primary);
  color: var(--color-primary);
}
.day-sheet {
  display: none;
}
.day-sheet.active-day {
  display: block;
}
/* A full-width editorial masthead, not a separate information card. */
.brochure-cover {
  position: relative;
  isolation: isolate;
  display: grid;
  grid-template-columns: minmax(0, 1fr);
  align-items: center;
  gap: 28px;
  padding: clamp(24px, 4.5cqi, 56px);
  overflow: hidden;
  background: linear-gradient(
    125deg,
    var(--color-primary) 15%,
    color-mix(in srgb, var(--color-primary) 79%, var(--sky)) 100%
  );
  color: var(--color-on-brand);
}
.brochure-cover::before,
.brochure-cover::after {
  content: '';
  pointer-events: none;
  position: absolute;
  z-index: -1;
  top: -120px;
  right: -90px;
  width: min(450px, 70%);
  aspect-ratio: 1;
  border-radius: 50%;
  border: 1px solid rgb(255 255 255 / 15%);
}
.brochure-cover::after {
  top: -152px;
  right: -125px;
  width: min(510px, 80%);
}
.brochure-cover.with-photo {
  grid-template-columns: minmax(0, 1.2fr) minmax(0, 0.8fr);
}
.cover-copy {
  min-width: 0;
}
.cover-kicker {
  display: flex;
  align-items: center;
  flex-wrap: wrap;
  gap: 9px;
  font-size: 0.81rem;
  color: #e2eaf5;
}
.cover-kicker .cover-region {
  font-weight: 700;
}
.cover-edition {
  display: inline-block;
  color: var(--color-on-brand);
  font-size: 0.78rem;
  font-weight: 800;
  letter-spacing: 0.09em;
  border-left: 1px solid rgb(255 255 255 / 34%);
  padding-left: 9px;
}
#main-content .final-planner .brochure-cover h2 {
  color: var(--color-on-brand);
  font-size: clamp(2.15rem, 5.5cqi, 4rem);
  font-weight: 850;
  letter-spacing: -0.065em;
  line-height: 1.16;
  margin: 12px 0 9px;
  overflow-wrap: anywhere;
  text-wrap: balance;
}
.trip-meta {
  font-size: 0.87rem;
  color: #e0e9f5;
}
.cover-facts {
  display: flex;
  flex-wrap: wrap;
  gap: 14px 22px;
  margin: 22px 0 0;
  padding-top: 17px;
  border-top: 1px solid rgb(255 255 255 / 26%);
}
.cover-facts > div {
  min-width: 0;
  display: grid;
  gap: 3px;
}
.cover-facts dt {
  font-size: 0.75rem;
  color: #e0e9f5;
}
.cover-facts dd {
  margin: 0;
  font-weight: 750;
  font-variant-numeric: tabular-nums;
  font-size: clamp(0.96rem, 1.9cqi, 1.25rem);
  color: var(--color-on-brand);
  overflow-wrap: anywhere;
}
.cover-facts dd span {
  display: inline;
  font-weight: 550;
  font-size: 0.75rem;
  color: #e0e9f5;
}
.cover-photo {
  justify-self: end;
  align-self: center;
  width: min(100%, 380px);
  margin: 0;
  transform: rotate(2deg);
  padding: 7px 7px 9px;
  background: var(--brochure-paper);
  box-shadow: 0 9px 24px rgb(8 24 49 / 28%);
}
.cover-photo img {
  display: block;
  width: 100%;
  aspect-ratio: 4 / 3;
  object-fit: cover;
  background: var(--sky);
}
.cover-photo figcaption {
  color: var(--color-primary);
  padding: 7px 4px 0;
  font-size: 0.79rem;
  font-weight: 700;
  text-align: right;
}
/* The day unfolds as a continuous route, with irregular photo frames and
   readable titles instead of a grid of identical destination cards. */
.route-section {
  position: relative;
  padding: clamp(20px, 3.8cqi, 42px);
}
.route-heading {
  display: flex;
  justify-content: space-between;
  align-items: baseline;
  flex-wrap: wrap;
  gap: 5px 12px;
  border-bottom: 1px solid var(--color-border);
  padding-bottom: 12px;
  margin-bottom: 17px;
}
#main-content .final-planner .route-heading h3 {
  color: var(--color-primary);
  font-size: clamp(1.22rem, 2.7cqi, 1.75rem);
  font-weight: 800;
  letter-spacing: -0.045em;
}
.route-heading p {
  color: var(--ink-muted);
  font-size: 0.76rem;
}
.journey-route {
  list-style: none;
  padding: 0;
  margin: 0;
}
.route-entry {
  position: relative;
  min-width: 0;
}
.route-terminal,
.route-transfer {
  position: relative;
  display: flex;
  justify-content: center;
  align-items: center;
  gap: 10px;
  text-align: left;
}
.route-terminal {
  display: grid;
  grid-template-columns: minmax(0, 1fr) 66px minmax(0, 1fr);
  gap: 0 16px;
  padding: 7px 0;
}
.route-terminal > div {
  grid-column: 3;
  justify-self: start;
  min-width: 0;
  display: flex;
  align-items: baseline;
  gap: 7px;
  flex-wrap: wrap;
  background: var(--brochure-paper);
  position: relative;
  padding: 4px 7px;
  border-radius: 5px;
}
.terminal-dot {
  grid-column: 2;
  justify-self: center;
  width: 12px;
  height: 12px;
  border: 3px solid var(--color-primary);
  border-radius: 50%;
  background: var(--brochure-paper);
  z-index: 1;
  flex: 0 0 auto;
}
.terminal-time {
  font-size: 0.95rem;
  color: var(--color-primary);
  font-weight: 800;
  font-variant-numeric: tabular-nums;
}
.terminal-name {
  font-size: 0.81rem;
  color: var(--ink-muted);
  font-weight: 650;
  overflow-wrap: anywhere;
}
.route-terminal::before,
.route-transfer::before,
.journey-stop::before {
  content: '';
  position: absolute;
  top: 0;
  bottom: 0;
  left: 50%;
  transform: translateX(-50%);
  width: 0;
  border-left: 2px dashed var(--route-line);
  pointer-events: none;
}
.start-terminal::before {
  top: 50%;
}
.end-terminal::before {
  bottom: 50%;
}
.route-transfer {
  min-height: 32px;
}
.route-transfer span {
  position: relative;
  z-index: 1;
  color: var(--color-primary);
  background: var(--sky);
  font-size: 0.73rem;
  font-weight: 650;
  line-height: 1.35;
  padding: 4px 8px;
  border-radius: 5px;
  white-space: nowrap;
}
.journey-stop {
  position: relative;
  display: grid;
  grid-template-columns: minmax(0, 1fr) 66px minmax(0, 1fr);
  grid-template-areas: 'visual marker copy';
  align-items: center;
  gap: 0 16px;
  padding: 17px 0;
  min-width: 0;
}
.journey-stop.photo-right {
  grid-template-areas: 'copy marker visual';
}
.journey-marker {
  position: relative;
  grid-area: marker;
  align-self: center;
  justify-self: center;
  z-index: 1;
}
.journey-marker span {
  display: grid;
  place-items: center;
  width: 38px;
  height: 38px;
  border: 3px solid var(--brochure-paper);
  border-radius: 50%;
  background: var(--color-primary);
  color: var(--color-on-brand);
  font-size: 0.88rem;
  letter-spacing: 0.025em;
  font-weight: 800;
  box-shadow: 0 0 0 1px var(--route-line);
}
.journey-photo {
  grid-area: visual;
  width: min(100%, 330px);
  justify-self: center;
  background: white;
  padding: 6px 6px 11px;
  border: 1px solid var(--color-border);
  box-shadow: 0 5px 13px rgb(23 50 91 / 10%);
  transform: rotate(-1.7deg);
  margin: 0;
}
.journey-photo img {
  width: 100%;
  display: block;
  aspect-ratio: 16 / 10;
  object-fit: cover;
  background: var(--sky);
}
.photo-right .journey-photo {
  transform: rotate(1.6deg);
  width: min(100%, 305px);
}
.photo-right .journey-photo img {
  aspect-ratio: 3 / 2;
}
.lead-stop .journey-photo {
  width: min(100%, 360px);
}
.journey-copy {
  grid-area: copy;
  min-width: 0;
  padding: 4px 4px;
}
.visit-clock {
  display: flex;
  align-items: baseline;
  flex-wrap: wrap;
  gap: 3px 9px;
  color: var(--color-primary);
  font-weight: 760;
  font-variant-numeric: tabular-nums;
  font-size: 0.92rem;
  line-height: 1.4;
}
.visit-clock span {
  font-size: 0.77rem;
  color: var(--ink-muted);
  font-weight: 500;
}
.visit-type {
  display: flex;
  align-items: baseline;
  flex-wrap: wrap;
  gap: 6px;
  color: var(--route-ink);
  font-weight: 650;
  font-size: 0.74rem;
  margin-top: 7px;
}
.ai-added {
  padding: 2px 6px;
  border-radius: 4px;
  background: var(--sky);
  color: var(--color-primary);
  font-size: 0.68rem;
  font-weight: 700;
}
#main-content .final-planner .journey-copy h3 {
  margin: 3px 0 7px;
  color: var(--color-primary);
  font-size: clamp(1.15rem, 3cqi, 2rem);
  font-weight: 800;
  line-height: 1.25;
  letter-spacing: -0.045em;
  overflow-wrap: anywhere;
  text-wrap: balance;
}
.place-description {
  color: var(--color-text);
  font-size: 0.88rem;
  line-height: 1.55;
  overflow-wrap: anywhere;
  white-space: pre-wrap;
}
.travel-note {
  margin-top: 10px;
  padding-left: 10px;
  border-left: 3px solid var(--route-line);
  font-size: 0.84rem;
  color: var(--color-text);
  line-height: 1.55;
  white-space: pre-wrap;
  overflow-wrap: anywhere;
}
.travel-note b {
  display: inline-block;
  margin-right: 7px;
  color: var(--color-primary);
  font-size: 0.74rem;
  font-weight: 750;
}
/* Photo-less places still look intentional: the actual time becomes the visual anchor. */
.journey-time {
  grid-area: visual;
  justify-self: end;
  display: grid;
  justify-items: end;
  padding: 3px 12px;
  color: var(--color-primary);
  font-variant-numeric: tabular-nums;
  line-height: 1.18;
  min-width: 0;
}
.journey-time strong {
  font-size: clamp(1.65rem, 4.4cqi, 2.8rem);
  font-weight: 800;
  letter-spacing: -0.05em;
  overflow-wrap: anywhere;
}
.journey-time span {
  font-size: 1.05rem;
  font-weight: 650;
  overflow-wrap: anywhere;
}
.journey-time small {
  margin-top: 5px;
  font-size: 0.77rem;
  color: var(--ink-muted);
}
.photo-right .journey-time {
  justify-self: start;
  justify-items: start;
}
.no-photo .visit-type {
  margin-top: 0;
}
.free-day {
  display: grid;
  gap: 5px;
  justify-items: start;
  padding: 24px 0 28px;
  color: var(--ink-muted);
}
.free-day strong {
  color: var(--color-primary);
  font-size: 1.45rem;
  font-weight: 750;
}
.free-day p {
  font-size: 0.87rem;
}
.planner-footer {
  border-top: 1px solid var(--color-border);
  padding: 14px clamp(18px, 3.8cqi, 42px);
  display: grid;
  gap: 7px;
  font-size: 0.8rem;
  color: var(--ink-muted);
  background: #f2f6fb;
  overflow-wrap: anywhere;
}
.planner-footer small {
  font-size: 0.75rem;
}
.overtime {
  color: #934234;
  font-weight: 700;
}
.plan-explanation summary {
  cursor: pointer;
  color: var(--color-primary);
  font-weight: 700;
}
.plan-explanation p {
  margin: 7px 0;
  white-space: pre-wrap;
}
.print-explanation {
  display: none;
  white-space: pre-wrap;
}
@container (max-width: 650px) {
  .brochure-cover.with-photo {
    gap: 16px;
    grid-template-columns: minmax(0, 1fr);
  }
  .cover-photo {
    justify-self: start;
    width: min(100%, 340px);
    transform: rotate(1deg);
  }
  .cover-photo img {
    aspect-ratio: 16 / 9;
  }
  .cover-facts {
    gap: 13px 18px;
    margin-top: 18px;
    padding-top: 13px;
  }
  .journey-stop,
  .route-terminal {
    grid-template-columns: minmax(0, 1fr) 42px minmax(0, 1fr);
    gap: 0 8px;
  }
  .journey-marker span {
    width: 32px;
    height: 32px;
    font-size: 0.76rem;
  }
}
@container (max-width: 490px) {
  .day-tabs {
    padding-inline: 12px;
    gap: 13px;
  }
  .brochure-cover {
    padding: 24px 19px;
  }
  #main-content .final-planner .brochure-cover h2 {
    font-size: clamp(1.95rem, 8cqi, 2.5rem);
  }
  .cover-facts dd {
    font-size: 0.95rem;
  }
  .route-section {
    padding: 20px 16px 24px;
  }
  .route-heading {
    margin-bottom: 14px;
  }
  .route-terminal {
    grid-template-columns: 36px minmax(0, 1fr);
    gap: 8px;
  }
  .route-terminal .terminal-dot {
    grid-column: 1;
  }
  .route-terminal > div {
    grid-column: 2;
    padding-inline: 0;
  }
  .route-transfer {
    justify-content: flex-start;
  }
  .route-terminal::before,
  .route-transfer::before,
  .journey-stop::before {
    left: 18px;
  }
  .route-transfer {
    padding-left: 35px;
  }
  .journey-stop,
  .journey-stop.photo-right {
    grid-template-columns: 36px minmax(0, 1fr);
    grid-template-areas: 'marker visual' '. copy';
    align-items: start;
    gap: 8px;
    padding: 9px 0 17px;
  }
  .journey-marker {
    align-self: start;
    margin-top: 9px;
  }
  .journey-photo,
  .photo-right .journey-photo,
  .lead-stop .journey-photo {
    width: min(100%, 320px);
    justify-self: start;
    transform: none;
    padding: 5px 5px 8px;
  }
  .journey-copy {
    padding: 0 3px;
  }
  .journey-time,
  .photo-right .journey-time {
    justify-self: start;
    justify-items: start;
    display: flex;
    align-items: baseline;
    flex-wrap: wrap;
    gap: 4px 8px;
    padding: 5px 3px 0;
  }
  .journey-time strong {
    font-size: 1.45rem;
  }
  .journey-time span {
    font-size: 0.93rem;
  }
  .journey-time small {
    margin-top: 0;
  }
  #main-content .final-planner .journey-copy h3 {
    font-size: 1.28rem;
  }
}
@media print {
  :global(#app:has(.final-planner) .site-header),
  :global(#app:has(.final-planner) .skip-link) {
    display: none !important;
  }
  :global(#main-content:has(.final-planner)) {
    padding: 0 !important;
    max-width: none !important;
    margin: 0 !important;
  }
  .planner-head,
  .day-tabs {
    display: none !important;
  }
  .planner-paper {
    box-shadow: none;
    border: 0;
    border-radius: 0;
    overflow: visible;
  }
  .day-sheet {
    display: block !important;
    break-before: page;
  }
  .day-sheet:first-of-type {
    break-before: auto;
  }
  .brochure-cover {
    padding: 7mm;
    break-inside: avoid;
    gap: 5mm;
  }
  .brochure-cover.with-photo {
    grid-template-columns: minmax(0, 1.25fr) minmax(0, 0.75fr);
  }
  #main-content .final-planner .brochure-cover h2 {
    font-size: 26pt;
  }
  .cover-photo {
    width: min(100%, 56mm);
    transform: none;
  }
  .cover-facts {
    margin-top: 4mm;
    padding-top: 3mm;
    gap: 3mm 5mm;
  }
  .route-section {
    padding: 5mm 7mm;
  }
  .route-heading {
    break-after: avoid;
  }
  .route-entry,
  .route-terminal {
    break-inside: avoid;
  }
  .route-terminal {
    grid-template-columns: minmax(0, 1fr) 12mm minmax(0, 1fr);
    gap: 0 2mm;
  }
  .route-terminal .terminal-dot {
    grid-column: 2;
  }
  .route-terminal > div {
    grid-column: 3;
  }
  .route-terminal::before,
  .route-transfer::before,
  .journey-stop::before {
    left: 50%;
  }
  .route-transfer {
    justify-content: center;
    padding-left: 0;
  }
  .journey-stop,
  .journey-stop.photo-right {
    grid-template-columns: minmax(0, 1fr) 12mm minmax(0, 1fr);
    gap: 0 2mm;
    padding: 3mm 0;
  }
  .journey-stop {
    grid-template-areas: 'visual marker copy';
  }
  .journey-stop.photo-right {
    grid-template-areas: 'copy marker visual';
  }
  .journey-photo,
  .photo-right .journey-photo,
  .lead-stop .journey-photo {
    transform: none;
    width: min(100%, 65mm);
    padding: 1.5mm;
  }
  .journey-photo img {
    max-height: 40mm;
  }
  #main-content .final-planner .journey-copy h3 {
    font-size: 15pt;
  }
  .journey-time,
  .photo-right .journey-time {
    display: grid;
  }
  .journey-time strong {
    font-size: 21pt;
  }
  .planner-footer {
    break-inside: avoid;
  }
  .plan-explanation {
    display: none;
  }
  .print-explanation {
    display: block;
  }
  .final-planner {
    -webkit-print-color-adjust: exact;
    print-color-adjust: exact;
  }
}
</style>
