<template>
  <section class="planner">
    <header class="planner-top">
      <h1>일정 추천</h1>
      <BaseButton variant="secondary" @click="openLibrary">
        <svg
          width="17"
          height="17"
          viewBox="0 0 24 24"
          fill="none"
          stroke="currentColor"
          stroke-width="1.8"
          aria-hidden="true"
        >
          <path d="M6 4q0-1 1-1h10q1 0 1 1v17l-6-4-6 4z" /></svg
        >저장한 일정
      </BaseButton>
    </header>
    <section class="control-bar" aria-label="여행 조건" :class="{ expanded: conditionsOpen }">
      <div class="control-field region-field">
        <span>여행 지역</span>
        <RegionSelect :model-value="region.id" @update:model-value="changeRegion" />
      </div>
      <button
        class="conditions-toggle"
        type="button"
        :aria-expanded="conditionsOpen"
        @click="conditionsOpen = !conditionsOpen"
      >
        {{ conditionsOpen ? '조건 접기 −' : '날짜 · AI 설정 ＋' }}
      </button>
      <label class="control-field">
        <span>출발일</span>
        <input type="date" :value="startDate" @change="shiftDate($event.target.value)" />
      </label>
      <label class="control-field duration-field">
        <span>여행 기간</span>
        <select v-model="courseDays" aria-label="여행 기간">
          <option v-for="n in 14" :key="n" :value="n">
            {{ n === 1 ? '당일치기' : n - 1 + '박 ' + n + '일' }}
          </option>
        </select>
      </label>
      <label class="control-field prompt-field">
        <span>AI 요청 키워드</span>
        <input v-model="preference" maxlength="240" placeholder="예: 바다가 보이는 산책길" />
      </label>
      <BaseButton
        class="generate-button"
        :disabled="generating || !startDate || !region.id || trip.status !== 'ready' || !!draft"
        @click="generateCourse()"
      >
        <svg width="18" height="18" viewBox="0 0 24 24" fill="currentColor" aria-hidden="true">
          <path
            d="M10 2Q11 11 20 12Q11 13 10 22Q9 13 0 12Q9 11 10 2M19 0Q19 5 24 5Q19 5 19 10Q19 5 14 5Q19 5 19 0"
          />
        </svg>
        {{ generating ? '코스 구성 중…' : 'AI 코스 추천' }}</BaseButton
      >
      <div class="control-actions">
        <BaseButton
          v-if="!draft"
          variant="secondary"
          :disabled="!startDate || !!dateError || !stops.length || generating"
          @click="saveOpen = true"
          >일정 저장</BaseButton
        >
        <BaseButton v-else :disabled="generating" @click="applyCourse">내 일정에 적용</BaseButton>
      </div>
    </section>

    <p v-if="courseNeedsLogin || recommendationNeedsLogin" class="compact-message" role="status">
      AI 추천은 로그인 후 이용할 수 있어요.
      <button type="button" @click="signInForRecommendation">로그인하고 추천 받기</button>
    </p>

    <div v-if="draft" class="compact-message">
      <span
        >{{ courseResult?.mode === 'basic' ? '거리 기준 기본 코스' : 'AI 추천 코스' }}를 편집
        중입니다.</span
      >
      <button type="button" :disabled="generating" @click="discardCourse">편집 취소</button>
    </div>

    <div
      class="workspace"
      :class="{ 'show-plan': mobileView === 'plan', 'show-map': mobileView === 'map' }"
    >
      <div class="summary-toggle">
        <button
          type="button"
          aria-controls="plan-panel"
          :aria-expanded="mobileView === 'plan'"
          @click="toggleView('plan')"
        >
          내 일정 · {{ inDay.length }}곳
        </button>
        <button
          type="button"
          aria-controls="map-panel"
          :aria-expanded="mobileView === 'map'"
          @click="toggleView('map')"
        >
          경로 지도
        </button>
      </div>
      <div id="plan-panel" class="surface left-panel">
        <section
          v-show="!finding"
          class="builder"
          aria-label="일차별 코스 편집"
          :aria-busy="generating"
        >
          <header class="section-heading">
            <div>
              <h2>내 여행 일정</h2>
              <button
                ref="addButton"
                class="add-stop"
                type="button"
                :disabled="generating || !region.id || !!dateError || stops.length >= 100"
                @click="openFinder()"
              >
                ＋ 장소 담기
              </button>
            </div>
            <div class="heading-actions">
              <label class="departure-field"
                >출발 시각 <input type="time" :disabled="generating" v-model="start" required
              /></label>
              <button
                class="secondary-button"
                type="button"
                :disabled="generating || inDay.length < 3"
                @click="optimize"
              >
                동선 최적화
              </button>
            </div>
          </header>
          <p v-if="courseResult?.mode === 'basic'" class="hint" role="status">
            {{ courseResult.notice || 'AI 추천을 불러오지 못해 거리 기준 기본 코스를 표시합니다.' }}
            <button :disabled="generating" @click="retryCourse">다시 시도</button>
          </p>
          <details v-else-if="courseResult?.mode === 'ai'" class="explanation">
            <summary>
              {{ courseResult.segment ? '선택 구간 AI 추천 설명' : 'AI 추천 설명' }}
            </summary>
            <template v-if="courseUnchanged && courseResult.explanation">
              <p class="hint">{{ courseResult.explanation }}</p>
            </template>
            <p v-else-if="courseResult.explanation" class="hint">
              일정이 변경되어 이전 AI 설명을 숨겼어요.
            </p>
            <p v-else class="hint">AI가 코스를 반환했지만 추천 설명은 제공하지 않았어요.</p>
          </details>
          <p v-if="courseError || dateError" role="alert">{{ courseError || dateError }}</p>
          <p v-if="notice || toast" role="status" class="hint">{{ toast || notice }}</p>
          <RequestState
            v-if="trip.status === 'error'"
            error="여행 정보를 불러오지 못했어요."
            @retry="trip.load"
          />
          <p v-if="trip.issue && !libraryOpen && !saveOpen" role="alert">{{ trip.issue }}</p>
          <nav v-if="days.length > 1" class="tabs" aria-label="여행 일차">
            <button
              :aria-pressed="selectedDay === 'all'"
              :disabled="generating"
              @click="selectedDay = 'all'"
            >
              전체
            </button>
            <button
              v-for="(day, i) in days"
              :key="day"
              :aria-pressed="selectedDay === day"
              :disabled="generating"
              @click="selectedDay = day"
            >
              {{ i + 1 }}일차
            </button>
          </nav>
          <fieldset :disabled="generating">
            <div v-if="days.length > 1" class="dayhead">
              <strong>{{
                selectedDay === 'all' ? '전체 일정' : selectedDay || '방문 일정'
              }}</strong>
            </div>
            <div v-if="!stops.length && !draft" class="starter">
              <p>첫 장소를 담거나 테마를 골라 여행을 시작하세요.</p>
              <button class="start-trip" type="button" :disabled="!region.id" @click="openFinder()">
                추천 장소 둘러보기 →
              </button>
              <div class="themes">
                <button
                  v-for="theme in themes"
                  :key="theme.id"
                  type="button"
                  class="theme"
                  :class="theme.id"
                  :disabled="!trip.regions.some((r) => r.id === theme.id)"
                  :aria-pressed="region.id === theme.id && preference === theme.keyword"
                  @click="selectTheme(theme)"
                >
                  <span>{{ theme.label }}</span>
                  <strong>{{ theme.keyword }}</strong>
                  <ThemeArt :region="theme.id" />
                </button>
              </div>
            </div>
            <p v-else-if="!inDay.length" class="empty">이 일차에 방문할 장소를 담아 보세요.</p>
            <div v-if="stops.length" class="proposal-bar">
              <label>
                <input
                  type="checkbox"
                  :checked="checkedPlaces.length === stops.length"
                  :indeterminate="checkedPlaces.length > 0 && checkedPlaces.length < stops.length"
                  @change="checkedIds = $event.target.checked ? stops.map((p) => p.id) : []"
                />
                {{ days.length > 1 ? '모든 일차 전체 선택' : '전체 선택' }}
              </label>
              <small aria-live="polite"
                >{{ checkedPlaces.length }} / {{ stops.length }}곳 선택</small
              >
              <button
                class="replace-button"
                type="button"
                :disabled="!checkedPlaces.length || generating"
                @click="proposal = checkedPlaces"
              >
                여행담에 제안하기
              </button>
            </div>
            <CourseTimeline
              v-model:checked-ids="checkedIds"
              :places="inDay"
              :legs="legs"
              :stays="stays"
              :notes="notes"
              :day-of="dayOf"
              :group="group"
              :selected="selectedId"
              :disabled="generating"
              @select="selectCard"
              @move="move"
              @replace="openFinder"
              @remove="removePlace"
            >
              <template #default="{ place: p }">
                <div class="slot-details">
                  <label
                    >체류 시간(분)<input
                      type="number"
                      min="1"
                      max="1440"
                      :value="stays[p.id] ?? p.minutes"
                      @change="updateStay(p, $event.target)"
                  /></label>
                  <label
                    >메모<input
                      v-model="notes[p.id]"
                      maxlength="300"
                      placeholder="예약 시간, 하고 싶은 일 등"
                  /></label>
                  <label v-if="days.length > 1"
                    >방문일<select
                      :value="visitDates[p.id] || startDate"
                      @change="visitDates[p.id] = $event.target.value"
                    >
                      <option v-for="day in days" :key="day" :value="day">{{ day }}</option>
                    </select></label
                  >
                </div>
              </template>
            </CourseTimeline>
            <p v-if="totals && inDay.length > 1 && selectedDay !== 'all'" class="route-summary">
              {{ walkLabel(Number(totals.km), totals.minutes, true) }}
            </p>
            <details v-if="inDay.length && selectedDay !== 'all'" class="drawer">
              <summary>선택한 구간만 다시 추천</summary>
              <div class="range">
                <label
                  >시작 장소<select v-model="from" aria-label="시작 장소">
                    <option v-for="(p, i) in inDay" :key="p.id" :value="i">
                      {{ i + 1 }}. {{ p.name }}
                    </option>
                  </select></label
                >
                <label
                  >마지막 장소<select v-model="to" aria-label="마지막 장소">
                    <option v-for="(p, i) in inDay" :disabled="i < from" :key="p.id" :value="i">
                      {{ i + 1 }}. {{ p.name }}
                    </option>
                  </select></label
                >
              </div>
              <label
                >구간 요청<input
                  v-model="partialPrompt"
                  maxlength="240"
                  placeholder="예: 오후에는 실내 위주로"
              /></label>
              <button @click="regenerate">이 구간 다시 추천</button>
            </details>
          </fieldset>
        </section>
        <PlaceDrawer
          v-if="finding"
          v-model:query="query"
          v-model:filter="filter"
          :filters="filters"
          :region="region"
          :target="target"
          :places="ranked"
          :busy="generating"
          :loading="searching || recommending || nearBusy || regionLoading"
          :error="candidateError || regionError"
          :search-term="searchTerm"
          :search-page="searchPage"
          :has-more="hasMore"
          :can-add="!!region.id && !dateError && stops.length < 100"
          @search="search"
          @reset="clearSearch"
          @close="closeFinder"
          @pick="pickPlace"
        />
      </div>
      <section id="map-panel" class="surface map-panel" aria-label="구글맵 동선 개략도">
        <header class="section-heading map-heading">
          <PlannerCompass />
          <div>
            <p class="eyebrow">ROUTE MAP</p>
            <h2>{{ selectedDay === 'all' ? '전체 여행 경로' : '선택한 일차 경로' }}</h2>
          </div>
          <span v-if="inDay.length" class="route-count">{{ inDay.length }}개 장소</span>
        </header>
        <RouteMap
          v-if="inDay.length"
          :region="region.label"
          :stops="inDay"
          :selected="selectedId"
          :day-by-id="mapDays"
          :day-colors="dayColors"
          @select="selectMarker"
        />
        <div v-else class="map-empty">
          <iframe
            loading="lazy"
            :src="regionMap"
            :title="(region.label || '대한민국') + ' 지도'"
            referrerpolicy="strict-origin-when-cross-origin"
            allowfullscreen
          ></iframe>
          <span><TravelIcon name="여행코스" />장소를 추가하면 이동 경로가 그려져요</span>
        </div>
        <p v-if="target" class="map-selection">
          <strong>{{ target.name }}</strong> 교체 대기 중
        </p>
      </section>
    </div>
    <CourseProposal
      v-if="proposal.length"
      :places="proposal"
      :region="region"
      :start-date="startDate"
      :duration="Math.max(days.length, courseDays)"
      @submitted="checkedIds = []"
      @close="proposal = []"
    />
    <BaseModal v-model="saveOpen" title="일정 저장"
      ><form @submit.prevent="save(saveConflict)">
        <BaseInput v-model="name" label="일정 이름" maxlength="70" required /><BaseButton
          type="submit"
          :disabled="!startDate || !!dateError || saving || !name.trim() || !start"
          >{{ saveConflict ? '새 일정으로 저장' : '저장하기' }}</BaseButton
        >
      </form>
      <BaseAlert v-if="trip.issue" variant="error">{{ trip.issue }}</BaseAlert>
      <p v-if="saveConflict">현재 편집은 새 일정에 저장돼요. 기존 일정에는 최신 변경이 남아요.</p>
    </BaseModal>
    <BaseModal v-model="libraryOpen" title="저장한 일정"
      ><BaseAlert v-if="trip.issue" variant="error">{{ trip.issue }}</BaseAlert>
      <LoadingSpinner v-if="loadingPlans || openingPlan" />
      <p v-else-if="!trip.issue && !saved.length">아직 저장한 일정이 없습니다.</p>
      <div v-for="item in saved" :key="item.id" class="saved-plan-row">
        <button
          class="row-link"
          :disabled="!!deletingPlan || !!openingPlan"
          @click="openSaved(item)"
        >
          {{ item.name }} <small>{{ item.ids.length }}곳 · {{ item.start }}</small>
        </button>
        <BaseButton
          variant="secondary"
          :aria-label="item.name + ' 일정 삭제'"
          :disabled="!!deletingPlan || !!openingPlan"
          @click="deletePlan(item)"
          >{{ deletingPlan === item.id ? '삭제 중…' : '삭제' }}</BaseButton
        >
      </div></BaseModal
    >
  </section>
</template>
<script setup>
import { computed, ref, watch, nextTick } from 'vue'
import { usePlanner } from '@/composables/planner/usePlanner'
import { meters } from '@/stores/exploreTray'
import { travelApi } from '@/services/travelApi'
import RegionSelect from '@/components/explore/RegionSelect.vue'
import TravelIcon from '@/components/explore/TravelIcon.vue'
import ThemeArt from './ThemeArt.vue'
import CourseTimeline from './CourseTimeline.vue'
import CourseProposal from './CourseProposal.vue'
import BaseButton from '@/components/common/BaseButton.vue'
import BaseModal from '@/components/common/BaseModal.vue'
import BaseAlert from '@/components/common/BaseAlert.vue'
import BaseInput from '@/components/common/BaseInput.vue'
import LoadingSpinner from '@/components/common/LoadingSpinner.vue'
import RequestState from '@/components/common/RequestState.vue'
import PlaceDrawer from './PlaceDrawer.vue'
import { walkLabel } from './walkLabel.js'
import PlannerCompass from './PlannerCompass.vue'
import RouteMap from '@/components/trip/RouteMap.vue'
const mobileView = ref('plan')
const conditionsOpen = ref(false)
function toggleView(view) {
  mobileView.value = view
}
const proposal = ref([])
const {
  region,
  trip,
  courseDays,
  startDate,
  endDate,
  visitDates,
  applyImportedDates,
  deletePlan,
  deletingPlan,
  preference,
  notes,
  stays,
  alternatives,
  draft,
  courseResult,
  courseUnchanged,
  generateCourse,
  applyCourse,
  discardCourse,
  changeRegion,
  generating,
  courseError,
  courseNeedsLogin,
  recommendationNeedsLogin,
  signInForRecommendation,
  notice,
  toast,
  stops,
  inDay,
  selectedDay,
  legs,
  totals,
  start,
  dateError,
  dayOf,
  move,
  removePlace,
  addPlace,
  replacePlace,
  setDayOrder,
  query,
  search,
  searchTerm,
  searching,
  candidates,
  candidateError,
  searchPage,
  hasMore,
  recommending,
  clearSearch,
  openLibrary,
  save,
  saveConflict,
  openSaved,
  openingPlan,
  regionLoading,
  regionError,
  loadRegionPlaces,
  saved,
  saving,
  saveOpen,
  libraryOpen,
  loadingPlans,
  name,
} = usePlanner()
const checkedIds = ref([])
const checkedPlaces = computed(() => stops.value.filter((p) => checkedIds.value.includes(p.id)))
watch(stops, (places) => {
  const available = new Set(places.map((p) => p.id))
  checkedIds.value = checkedIds.value.filter((id) => available.has(id))
})
const themes = [
  { id: 'busan', label: '부산', keyword: '바다 보이는 산책길' },
  { id: 'seongsu', label: '서울 성수', keyword: '감성 카페 투어' },
  { id: 'gyeongju', label: '경주', keyword: '역사·문화 나들이' },
]
watch(generating, (active) => {
  if (active) {
    finding.value = false
    targetId.value = ''
    mobileView.value = 'plan'
  }
})
function selectTheme(theme) {
  if (region.value.id !== theme.id) changeRegion(theme.id)
  preference.value = theme.keyword
  filter.value = '전체'
}
const regionMap = computed(() => {
  const { id, province, city, label } = region.value
  const q = !id ? '대한민국' : city === '전체' ? province : [province, city, label].join(' ')
  return 'https://maps.google.com/maps?' + new URLSearchParams({ q, hl: 'ko', output: 'embed' })
})
const dateAt = (day, offset) =>
  new Date(Date.parse(day) + offset * 86400000).toISOString().slice(0, 10)
const days = computed(() => {
  if (!startDate.value) return []
  const n =
    1 + (Date.parse(endDate.value || startDate.value) - Date.parse(startDate.value)) / 86400000
  return Array.from({ length: n }, (_, i) => dateAt(startDate.value, i))
})
const dayColors = ['#4F46E5', '#0EA5E9', '#F59E0B', '#10B981', '#EC4899', '#8B5CF6']
function shiftDate(day) {
  if (applyImportedDates(day)) return
  const old = startDate.value
  if (!day) {
    startDate.value = ''
    endDate.value = ''
    visitDates.value = {}
    return
  }
  const offset = old ? (Date.parse(day) - Date.parse(old)) / 86400000 : 0
  const last = old && endDate.value ? dateAt(endDate.value, offset) : day
  visitDates.value = Object.fromEntries(
    Object.entries(visitDates.value).map(([id, d]) => [id, dateAt(d, offset)]),
  )
  startDate.value = day
  endDate.value = last
  selectedDay.value = day
}
const targetId = ref(''),
  filter = ref('전체'),
  finding = ref(false),
  addButton = ref(null),
  nearby = ref([]),
  nearBusy = ref(false)
const target = computed(() => inDay.value.find((p) => p.id === targetId.value))
const selectedId = ref('')
const mapDays = computed(() => Object.fromEntries(inDay.value.map((p) => [p.id, dayOf(p.id)])))
function selectCard(id) {
  selectedId.value = id
  targetId.value = ''
}
function selectMarker(place) {
  if (!generating.value) selectedId.value = place.id
}
function openFinder(place) {
  if (place) selectedId.value = place.id
  targetId.value = place?.id || ''
  filter.value = '전체'
  clearSearch()
  loadRegionPlaces()
  finding.value = true
}
function closeFinder() {
  finding.value = false
  targetId.value = ''
  nextTick(() => addButton.value?.focus({ preventScroll: true }))
}
watch(
  () => region.value.id,
  () => {
    if (finding.value) closeFinder()
  },
)
watch(
  () => target.value?.id,
  async (_, __, cleanup) => {
    const p = target.value
    nearby.value = []
    nearBusy.value = false
    if (!p) return
    const ctl = new AbortController()
    cleanup(() => ctl.abort())
    nearBusy.value = true
    try {
      const r = await travelApi.searchPlaces(region.value.id, null, 1, ctl.signal, {
        lat: p.lat,
        lng: p.lng,
        radius: 10000,
      })
      if (!ctl.signal.aborted) {
        trip.remember(r.places)
        nearby.value = r.places
      }
    } catch {
      /* Retain the regional candidate pool when nearby lookup is unavailable. */
    } finally {
      if (!ctl.signal.aborted) nearBusy.value = false
    }
  },
)
function group(p) {
  return { 음식점: '맛집', 관광지: '명소' }[p.category] || p.category
}
const pool = computed(() => {
  const list = searchTerm.value
    ? candidates.value
    : [...alternatives.value, ...nearby.value, ...candidates.value, ...trip.places]
  const used = new Set(stops.value.map((p) => p.id))
  return [
    ...new Map(
      list.filter((p) => p.region === region.value.id && !used.has(p.id)).map((p) => [p.id, p]),
    ).values(),
  ]
})
const filters = computed(() => [
  ...new Set(['전체', '명소', '숙박', '맛집', '쇼핑', '문화시설', ...pool.value.map(group)]),
])
watch(filters, (v) => {
  if (!v.includes(filter.value)) filter.value = '전체'
})
function cost(list) {
  return list.slice(1).reduce((n, p, i) => n + meters(list[i], p), 0)
}
function detour(candidate) {
  const i = inDay.value.findIndex((p) => p.id === targetId.value)
  return cost([inDay.value[i - 1], candidate, inDay.value[i + 1]].filter(Boolean))
}
const ranked = computed(() => {
  const list = pool.value.filter((p) => filter.value === '전체' || group(p) === filter.value)
  if (target.value) list.sort((a, b) => score(a) - score(b))
  return list.slice(0, target.value && !searchTerm.value ? 5 : 20)
})
function score(p) {
  return detour(p) + meters(p, target.value) + (p.category === target.value.category ? 0 : 1200)
}
function pickPlace(p) {
  if (generating.value || !finding.value) return
  if (target.value) {
    replacePlace(target.value, p)
    notice.value = p.name + '(으)로 교체했어요.'
    toast.value = ''
  } else {
    if (dateError.value || stops.value.length >= 100) return
    if (selectedDay.value === 'all') selectedDay.value = startDate.value
    addPlace(p)
  }
  selectedId.value = p.id
  closeFinder()
}
function optimize() {
  const groups =
    selectedDay.value === 'all'
      ? days.value.map((day) => inDay.value.filter((p) => dayOf(p.id) === day))
      : [inDay.value]
  const path = groups.flatMap((places) => {
    const optimized = [...places]
    let improved = true
    while (improved) {
      improved = false
      for (let i = 0; i < optimized.length - 1; i++)
        for (let j = i + 1; j < optimized.length; j++) {
          const before = optimized[i - 1],
            after = optimized[j + 1]
          const old =
            (before ? meters(before, optimized[i]) : 0) + (after ? meters(optimized[j], after) : 0)
          const next =
            (before ? meters(before, optimized[j]) : 0) + (after ? meters(optimized[i], after) : 0)
          if (next + 1 < old) {
            optimized.splice(i, j - i + 1, ...optimized.slice(i, j + 1).reverse())
            improved = true
          }
        }
    }
    return optimized
  })
  const change = cost(inDay.value) - cost(path)
  setDayOrder(path)
  toast.value = ''
  notice.value =
    change > 1
      ? '이동 거리가 짧아지도록 순서를 조정했어요.'
      : '현재 순서에서 더 짧은 동선을 찾지 못했어요.'
}
function updateStay(p, input) {
  if (input.value && input.validity.valid) stays.value[p.id] = Number(input.value)
  else input.value = stays.value[p.id] ?? p.minutes
}
const from = ref(0),
  to = ref(0),
  partialPrompt = ref('')
watch(
  [selectedDay, () => inDay.value.map((p) => p.id).join(',')],
  () => {
    from.value = 0
    to.value = Math.max(0, inDay.value.length - 1)
    if (!inDay.value.some((p) => p.id === selectedId.value)) selectedId.value = ''
    targetId.value = ''
  },
  { immediate: true },
)
watch(from, (i) => {
  if (to.value < i) to.value = i
})
async function regenerate() {
  const ids = inDay.value.slice(from.value, to.value + 1).map((p) => p.id)
  if (!ids.length) return
  const prompt = [
    legs.value[ids[0]]?.arrival,
    '부터',
    legs.value[ids.at(-1)]?.departure,
    '까지',
    inDay.value[from.value - 1] && '직전 방문지 ' + inDay.value[from.value - 1].name,
    inDay.value[to.value + 1] && '다음 방문지 ' + inDay.value[to.value + 1].name,
    partialPrompt.value,
  ]
    .filter(Boolean)
    .join(' ')
    .slice(0, 350)
  await generateCourse({ ids, prompt, day: selectedDay.value })
}
function retryCourse() {
  generateCourse(courseResult.value?.segment)
}
</script>
<style scoped>
.saved-plan-row {
  display: flex;
  align-items: center;
  gap: var(--space-2);
}
.saved-plan-row .row-link {
  min-width: 0;
  flex: 1;
  overflow-wrap: anywhere;
}
.planner {
  --panel-border: var(--color-border);
  --panel-shadow: 0 14px 34px rgba(38, 31, 84, 0.06);
  --muted: #686579;
  padding-block: 12px 24px;
}
.planner-top {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 10px;
  margin-bottom: 10px;
}
.planner-top h1 {
  font-size: 1.55rem;
}
.planner-top .button,
.control-bar .button {
  display: inline-flex;
  align-items: center;
  justify-content: center;
  gap: 7px;
  height: 38px;
  border-radius: 11px;
  white-space: nowrap;
  font-size: 0.9rem;
}
.planner-top .button {
  color: var(--ink-muted);
  border-color: var(--color-border);
}
.control-actions .secondary:disabled {
  opacity: 1;
  background: var(--cloud);
  color: #9395a4;
  border-color: var(--color-border);
}
.control-actions .secondary:enabled {
  background: var(--sky);
  border-color: var(--color-border);
}
.control-bar .generate-button:disabled {
  opacity: 1;
  background: var(--color-primary);
}
.control-bar .generate-button:enabled {
  box-shadow: 0 4px 10px #3b28cc26;
}
.planner .control-field :deep(:is(input, select)) {
  height: 38px;
  border-radius: 11px;
  font-size: 0.9rem;
  font-weight: 500;
}
.control-field span {
  font-weight: 650;
}
.control-bar {
  display: grid;
  grid-template-columns:
    minmax(125px, 1fr) minmax(145px, 0.92fr) minmax(100px, 0.7fr) minmax(130px, 1.6fr)
    auto auto;
  gap: 10px;
  align-items: flex-end;
  padding: 10px 16px;
  margin-bottom: 12px;
  border: 1px solid var(--panel-border);
  border-radius: 20px;
  background: #fff;
  box-shadow: var(--panel-shadow);
}
.control-field {
  min-width: 0;
  display: grid;
  gap: 5px;
  margin: 0;
  color: var(--ink-muted);
  font-size: 0.75rem;
  font-weight: 650;
}
.control-field input,
.control-field :deep(select),
.slot-details input,
.slot-details select,
.drawer input,
.drawer select {
  min-width: 0;
  width: 100%;
  height: 40px;
  border: 1px solid var(--color-border);
  border-radius: 10px;
  padding: 8px 10px;
  background: #fff;
  color: var(--color-heading);
  font: inherit;
}
.control-field input:focus,
.control-field :deep(select:focus),
.slot-details input:focus,
.slot-details select:focus {
  border-color: var(--color-primary);
  outline: 3px solid var(--sky);
}
.control-actions {
  display: flex;
  gap: 8px;
  align-items: center;
  justify-content: flex-end;
}
.control-actions :deep(.button),
.generate-button {
  white-space: nowrap;
}
.compact-message {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 12px;
  margin-bottom: 14px;
  padding: 10px 14px;
  border: 1px solid var(--color-border);
  border-radius: 12px;
  background: var(--sky);
  color: var(--color-primary);
  font-size: 0.85rem;
}
.workspace {
  display: grid;
  grid-template-columns: minmax(0, 44fr) minmax(0, 56fr);
  gap: 18px;
  align-items: start;
}
.surface {
  min-width: 0;
  border: 1px solid var(--panel-border);
  border-radius: 20px;
  background: #fff;
  padding: 14px;
  box-shadow: var(--panel-shadow);
}
.surface h2 {
  font-size: 1.18rem;
  margin: 0;
}
.surface h3 {
  font-size: 1rem;
  margin: 5px 0;
}
.section-heading,
.dayhead,
.tabs,
.range {
  display: flex;
  align-items: center;
  gap: 8px;
  flex-wrap: wrap;
}
.section-heading,
.dayhead {
  justify-content: space-between;
}
.section-heading {
  margin-bottom: 8px;
}
.eyebrow {
  margin-bottom: 3px;
  color: var(--color-primary);
  font-size: 0.72rem;
  font-weight: 750;
  letter-spacing: 0.08em;
  text-transform: uppercase;
}
.proposal-bar,
.proposal-bar label {
  display: flex;
  align-items: center;
  gap: 8px;
}
.proposal-bar {
  margin: 8px 0;
  flex-wrap: wrap;
}
.proposal-bar label {
  font-size: 0.85rem;
  font-weight: 600;
  min-height: 36px;
  cursor: pointer;
}
.proposal-bar input {
  width: 17px;
  height: 17px;
  accent-color: var(--color-primary);
}
.proposal-bar button {
  margin-left: auto;
}
.heading-actions {
  display: flex;
  flex-wrap: wrap;
  gap: 8px;
}
fieldset {
  min-width: 0;
  border: 0;
  margin: 0;
  padding: 0;
}
.slot-details label,
.drawer label,
.departure-field {
  display: grid;
  gap: 5px;
  margin: 9px 0;
  font-size: 0.8rem;
  font-weight: 600;
  color: var(--ink-muted);
}
.surface button,
summary {
  font: inherit;
  font-size: 0.8rem;
  cursor: pointer;
  color: var(--ink-muted);
}
.surface button {
  border: 1px solid var(--color-border);
  background: #fff;
  border-radius: 10px;
  padding: 7px 10px;
}
.surface button:disabled {
  opacity: 0.5;
  cursor: default;
}
.surface button[aria-pressed='true'] {
  color: var(--color-primary);
  background: var(--sky);
  border-color: var(--color-border);
}
.surface .secondary-button {
  color: var(--color-primary);
  background: var(--sky);
  border-color: var(--color-border);
}
.surface .replace-button {
  color: #fff;
  background: var(--color-primary);
  border-color: var(--color-primary);
}
.hint,
.empty {
  background: var(--sky);
  padding: 10px;
  border-radius: 9px;
  font-size: 0.85rem;
  color: var(--color-primary);
}
.tabs {
  padding: 11px 0;
  border-block: 1px solid var(--color-border);
  margin: 14px 0 12px;
}
.tabs button {
  border-radius: 999px;
}
.dayhead {
  font-size: 0.88rem;
}
.departure-field {
  display: flex;
  align-items: center;
  margin: 0;
}
.departure-field input {
  min-width: 0;
  width: 128px;
  padding: 8px 12px;
  height: 40px;
  font-size: 14px;
}
.departure-field input::-webkit-calendar-picker-indicator {
  margin-left: 6px;
}
.heading-actions .secondary-button:disabled {
  opacity: 1;
  background: var(--cloud);
  color: #9ca3af;
  border: 1px solid var(--color-border);
}
.starter {
  margin-top: 6px;
  text-align: center;
  color: var(--muted);
  font-size: 0.9rem;
  word-break: keep-all;
}
.themes {
  display: grid;
  grid-template-columns: repeat(3, minmax(0, 1fr));
  gap: 12px;
  margin-top: 6px;
}
.builder .theme {
  display: flex;
  flex-direction: column;
  align-items: flex-start;
  border: 1px solid transparent;
  background: var(--tint);
  border-radius: 16px;
  text-align: left;
  padding: 7px 0 0;
  overflow: hidden;
  color: var(--color-heading);
  transition:
    transform 0.2s,
    box-shadow 0.2s;
}
.busan {
  --tint: #e8f7ff;
  --accent: #126d9c;
}
.seongsu {
  --tint: #fff2e5;
  --accent: #a14d23;
}
.gyeongju {
  --tint: var(--sky);
  --accent: var(--color-primary);
}
.theme span,
.theme strong {
  padding: 0 6px 0 9px;
  font-weight: 700;
}
.theme span {
  color: var(--accent);
  font-size: 12px;
}
.theme strong {
  font-size: 0.82rem;
  letter-spacing: -0.04em;
  margin: 0 0 3px;
}
.theme svg {
  width: 100%;
  height: clamp(32px, 5dvh, 52px);
  margin-top: auto;
}
.builder .theme[aria-pressed='true'] {
  border-color: var(--accent);
  box-shadow: inset 0 0 0 1px var(--accent);
}
@media (hover: hover) and (prefers-reduced-motion: no-preference) {
  .theme:enabled:hover {
    transform: translateY(-4px);
    box-shadow: 0 8px 18px #24214e17;
  }
}
.slot-details {
  border-top: 1px solid var(--color-border);
  padding: 4px 16px 8px;
}
.explanation {
  margin-block: 0.5rem;
}
.drawer summary,
.explanation summary {
  width: fit-content;
  color: var(--color-primary);
  font-size: 0.76rem;
}
.muted,
small,
summary {
  font-size: 0.78rem;
  color: var(--ink-muted);
}
.drawer {
  margin-top: 9px;
}
.route-summary {
  margin-top: 12px;
  color: var(--ink-muted);
  font-size: 0.82rem;
}
.drawer {
  border-top: 1px solid var(--color-border);
  padding-top: 10px;
}
.range label {
  flex: 1;
  min-width: 0;
}
.map-panel {
  position: sticky;
  top: 76px;
  --map-height: clamp(220px, calc(100dvh - 402px), 800px);
}
.map-heading {
  justify-content: flex-start;
  margin-bottom: 10px;
}
.route-count {
  margin-left: auto;
  padding: 5px 9px;
  border-radius: 999px;
  background: var(--sky);
  color: var(--color-primary);
  font-size: 0.78rem;
  font-weight: 700;
}
.map-panel :deep(.google-map) {
  height: var(--map-height);
}
.map-empty {
  position: relative;
  height: calc(var(--map-height) + 4rem);
  background: var(--sky);
}
.map-empty iframe {
  width: 100%;
  height: 100%;
  border: 0;
  border-radius: 15px;
  display: block;
}
.map-empty span {
  position: absolute;
  bottom: 30px;
  left: 50%;
  transform: translateX(-50%);
  display: flex;
  align-items: center;
  justify-content: center;
  gap: 7px;
  width: max-content;
  max-width: 94%;
  padding: 10px 15px;
  background: #ffffffed;
  backdrop-filter: blur(8px);
  box-shadow: 0 3px 16px #17113022;
  border-radius: 24px;
  color: var(--color-primary);
  font-size: 13px;
  font-weight: 600;
  pointer-events: none;
  word-break: keep-all;
}
.map-empty svg {
  flex: none;
  color: var(--color-primary);
}

.map-selection {
  margin-top: 11px;
  padding: 9px 12px;
  border-radius: 10px;
  background: var(--sky);
  color: var(--color-primary);
  font-size: 0.82rem;
}
.left-panel {
  container-type: inline-size;
}
.builder {
  max-height: max(400px, calc(100dvh - 264px));
  overflow: auto;
  scrollbar-width: thin;
  padding: 2px 4px 12px;
}
.builder .section-heading > div {
  display: flex;
  justify-content: space-between;
  align-items: center;
  gap: 8px;
  width: 100%;
}
.builder .heading-actions {
  padding-block: 0.65rem;
  border-bottom: 1px solid var(--color-border);
}
.builder .add-stop,
.builder .start-trip {
  background: var(--color-primary);
  color: var(--paper);
  border-radius: var(--radius-pill);
  font-size: 0.87rem;
  font-weight: 700;
  padding: 0.55rem 0.95rem;
}
.builder .start-trip {
  margin: 1rem 0;
}
.starter {
  padding-block: clamp(1rem, 4dvh, 3rem);
}
.route-summary {
  padding: 0.55rem 0.85rem;
  background: var(--sky);
  border-radius: var(--radius-control);
}
.map-panel :deep(small),
.map-panel :deep(details) {
  display: block;
  margin-top: 0.6rem;
  line-height: 1.5;
  overflow-wrap: anywhere;
}
.map-panel :deep(summary) {
  cursor: pointer;
  color: var(--color-primary);
  font-size: 0.85rem;
}
.map-panel:has(details[open]) {
  position: static;
}
.map-panel:has(.map-selection) :deep(.google-map) {
  height: max(210px, calc(var(--map-height) - 3rem));
}
:global(#app:has(> main.page-inset > .planner)) {
  --page-gutter: clamp(1rem, 3vw, 4rem);
}
.planner-top .button,
.control-bar .button {
  min-height: 36px;
  padding-inline: 12px;
}
.conditions-toggle,
.summary-toggle {
  display: none;
}
.map-heading {
  position: relative;
  isolation: isolate;
}
.map-heading::after {
  content: '';
  position: absolute;
  inset: 0 0 0 48%;
  background:
    repeating-linear-gradient(90deg, var(--color-border) 0 1px, transparent 1px 1.2rem),
    repeating-linear-gradient(var(--color-border) 0 1px, transparent 1px 1.2rem);
  mask-image: linear-gradient(90deg, transparent, var(--color-primary));
  opacity: 0.52;
  z-index: -1;
}
.map-heading .route-count {
  font-family: var(--flight-type);
}
.map-heading svg {
  color: var(--color-primary);
}
.builder :deep(.course-timeline .info),
.builder :deep(.check-place) {
  min-height: 56px;
  padding-block: 5px;
}
.builder :deep(.grip) {
  margin-top: 6px;
}
.builder :deep(.number) {
  margin-top: 14px;
}
.builder :deep(.connected .row::before) {
  top: 45px;
}
.proposal-bar button,
.heading-actions button {
  font-size: 0.8rem;
}
.heading-actions {
  align-items: center;
}
.departure-field input {
  height: 34px;
  padding: 4px;
}
.themes {
  gap: 8px;
}
.tabs {
  padding: 5px 0;
  margin: 6px 0;
}
@container (max-width:420px) {
  .heading-actions {
    width: 100%;
    justify-content: space-between;
  }
  .proposal-bar {
    gap: 5px;
  }
  .proposal-bar button {
    padding: 6px;
    font-size: 0.76rem;
  }
  .proposal-bar label {
    font-size: 0.78rem;
  }
  .theme strong {
    font-size: 0.74rem;
  }
}
@media (max-width: 1024px) {
  .workspace {
    grid-template-columns: minmax(0, 1fr);
    gap: 10px;
  }

  .summary-toggle {
    display: grid;
    grid-template-columns: 1fr 1fr;
    gap: 8px;
  }
  .summary-toggle button {
    background: var(--paper);
    border: 1px solid var(--color-border);
    border-radius: var(--radius-control);
    color: var(--color-primary);
    font-weight: 700;
    padding: 0.65rem 0.3rem;
    cursor: pointer;
  }
  .summary-toggle button[aria-expanded='true'] {
    color: var(--paper);
    background: var(--color-primary);
  }
  .workspace:not(.show-map) .map-panel,
  .workspace:not(.show-plan) .left-panel {
    display: none;
  }
  .map-panel {
    position: static;
    grid-row: 2;
    --map-height: clamp(240px, 40dvh, 440px);
  }
  .control-bar {
    grid-template-columns: repeat(3, minmax(0, 1fr));
  }
  .control-bar .button {
    width: 100%;
  }
  .control-actions {
    min-width: 0;
  }
}
@media (max-width: 650px) {
  .conditions-toggle {
    display: block;
    align-self: end;
    font-weight: 650;
    font-size: 0.8rem;
    min-height: 34px;
    border: 1px solid var(--color-border);
    border-radius: 10px;
    background: var(--color-background);
    color: var(--color-primary);
  }
  .control-bar:not(.expanded) > label {
    display: none;
  }
  .control-bar .region-field {
    grid-column: auto;
  }
  .control-bar .region-field span {
    position: absolute;
    clip-path: inset(50%);
  }
  .summary-toggle button {
    font-size: 0.82rem;
  }
  .planner {
    padding-top: 8px;
  }
  .planner-top h1 {
    font-size: 1.28rem;
  }
  .control-bar {
    grid-template-columns: repeat(2, minmax(0, 1fr));
    padding: 10px;
    gap: 7px;
  }
  .region-field,
  .prompt-field {
    grid-column: 1/-1;
  }
  .planner .control-field :deep(:is(input, select)) {
    height: 34px;
    font-size: 0.82rem;
    padding: 4px;
  }
  .control-field {
    gap: 2px;
  }
  .control-bar .button {
    font-size: 0.82rem;
    padding-inline: 4px;
  }
  .map-empty span {
    font-size: 0.75rem;
  }
}
@media (max-width: 650px) and (max-height: 690px) {
  .planner-top {
    margin-bottom: 4px;
  }
  .planner-top .button {
    font-size: 0.75rem;
    min-height: 30px;
    height: 30px;
  }
  .control-bar {
    padding: 6px 9px;
    gap: 4px;
    margin-bottom: 6px;
  }
  .workspace {
    gap: 6px;
  }
  .summary-toggle button {
    padding-block: 0.45rem;
  }
}
</style>
