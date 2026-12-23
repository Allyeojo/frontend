<script setup>
import { ref, watch, onMounted, onBeforeUnmount } from 'vue'
import { travelApi } from '@/services/travelApi'
import { tripsApi } from '@/api/trips'
import { roomRegionName } from '@/config/places'
import PlaceThumbnail from './PlaceThumbnail.vue'
const props = defineProps({ room: Object })
const emit = defineEmits(['added'])
const category = ref('전체')
const selected = ref(new Map())
function toggle(place) {
  if (selected.value.delete(place.id)) return
  if (selected.value.size >= 100) {
    error.value = '한 번에 100곳까지 제안할 수 있어요.'
    return
  }
  selected.value.set(place.id, place)
}
function filter(value) {
  category.value = value
  search()
}
const query = ref(''),
  rows = ref([]),
  error = ref(''),
  loading = ref(false),
  saving = ref(false),
  searched = ref(false),
  page = ref(1),
  hasNext = ref(false),
  term = ref('')
let controller
async function search(n = 1) {
  if (saving.value) return
  controller?.abort()
  const current = (controller = new AbortController())
  if (n === 1) {
    term.value = query.value.trim()
    rows.value = []
    searched.value = false
  }
  loading.value = true
  error.value = ''
  try {
    const result = await travelApi.searchPlaces(
      props.room.region,
      category.value === '카페' ? '음식점' : category.value,
      n,
      current.signal,
      {
        keyword: [term.value, category.value === '카페' ? '카페' : ''].filter(Boolean).join(' '),
      },
    )
    if (current.signal.aborted) return
    rows.value = result.places
    hasNext.value = result.hasNext
    page.value = n
    searched.value = true
  } catch (e) {
    if (!current.signal.aborted) error.value = e.message
  } finally {
    if (!current.signal.aborted) loading.value = false
  }
}
const proposed = (id) => props.room.candidates.some((candidate) => candidate.placeId === id)
watch(
  () => props.room.candidates,
  () => {
    for (const id of selected.value.keys()) if (proposed(id)) selected.value.delete(id)
  },
)
async function submit() {
  const ids = [...selected.value.keys()].filter((id) => !proposed(id))
  if (!ids.length || saving.value) return
  saving.value = true
  error.value = ''
  try {
    const result = await tripsApi.proposePlaces(props.room, ids)
    emit('added', props.room.id, ids[0], result.addedCount)
  } catch (e) {
    error.value = (e.addedCount ? e.addedCount + '곳을 등록했어요. ' : '') + e.message
  } finally {
    saving.value = false
  }
}
onMounted(() => search())
onBeforeUnmount(() => controller?.abort())
</script>
<template>
  <div class="proposal">
    <div class="row">
      <small class="region">{{ roomRegionName(room) }}</small>
      <RouterLink
        class="recommend-link"
        :to="{ path: '/planner', query: { region: room.region, tripId: room.id } }"
        >추천에서 후보 찾기 ↗</RouterLink
      >
    </div>
    <form class="row" @submit.prevent="search()">
      <label
        ><input
          aria-label="장소명"
          type="search"
          v-model="query"
          placeholder="장소명 또는 키워드"
          maxlength="100" /></label
      ><button :disabled="loading || !!saving">검색</button>
    </form>
    <div class="filters" aria-label="장소 카테고리">
      <button
        v-for="f in ['전체', '관광지', '음식점', '카페', '문화시설']"
        :key="f"
        :aria-pressed="category === f"
        :disabled="!!saving"
        @click="filter(f)"
      >
        {{ f }}
      </button>
    </div>
    <div class="results">
      <p v-if="loading" role="status">장소를 찾는 중…</p>
      <p v-else-if="searched && !rows.length">검색 결과가 없습니다. 다른 장소명을 입력해 주세요.</p>
      <ul v-if="rows.length && !loading">
        <li v-for="p in rows" :key="p.id">
          <button
            type="button"
            :disabled="!!saving || proposed(p.id)"
            :aria-pressed="selected.has(p.id)"
            @click="toggle(p)"
          >
            <PlaceThumbnail :place="p" /><span class="place-copy">
              <span class="place-title"
                ><b :title="p.name">{{ p.name }}</b
                ><small>{{ p.category }}</small></span
              >
              <small :title="p.address || p.reason">{{
                p.address || p.reason || '주소 정보 없음'
              }}</small></span
            >
            <span class="action">{{
              proposed(p.id) ? '제안됨' : selected.has(p.id) ? '✓ 선택' : '선택'
            }}</span>
          </button>
        </li>
      </ul>
    </div>
    <nav class="pagination" aria-label="장소 검색 페이지" v-if="searched && (page > 1 || hasNext)">
      <button :disabled="loading || !!saving || page === 1" @click="search(page - 1)">이전</button
      ><span aria-live="polite">{{ page }}페이지</span
      ><button :disabled="loading || !!saving || !hasNext" @click="search(page + 1)">다음</button>
    </nav>

    <p role="alert" v-if="error">{{ error }}</p>
    <div class="selection" aria-label="선택한 장소">
      <small v-if="!selected.size">여러 장소를 선택해 한 번에 제안할 수 있어요.</small>
      <button
        v-for="place in selected.values()"
        :key="place.id"
        type="button"
        :disabled="saving"
        :aria-label="place.name + ' 선택 해제'"
        @click="toggle(place)"
      >
        {{ place.name }} ×
      </button>
    </div>
    <div class="submit-place">
      <button type="button" :disabled="saving || !selected.size" @click="submit">
        {{ saving ? '등록 중…' : selected.size + '곳 제안하기' }}
      </button>
    </div>
  </div>
</template>
<style scoped>
.proposal {
  height: min(570px, calc(100dvh - 150px));
  display: flex;
  flex-direction: column;
  min-width: 0;
}
.row,
.filters {
  display: flex;
  gap: 0.45rem;
  align-items: center;
  flex-wrap: wrap;
}
.region {
  color: var(--ink-muted);
  font-size: 0.82rem;
}

.proposal h2,
.proposal b,
.proposal h4 {
  font-weight: 700;
  overflow-wrap: anywhere;
}
.proposal form.row {
  align-items: end;
  flex-wrap: nowrap;
}
.proposal label {
  min-width: 0;
  flex: 1;
  display: grid;
  gap: 0.3rem;
}
.proposal input {
  min-width: 0;
  width: 100%;
}
.proposal form,
.filters {
  margin: 0.75rem 0;
}
.filters button,
.proposal form button {
  border: 0;
  border-radius: var(--radius-pill);
  background: var(--color-background-soft);
  padding: 0.42rem 0.8rem;
}
.filters {
  gap: 0.35rem;
  font-size: 0.8rem;
}
.filters button {
  padding: 0.42rem 0.45rem;
}
.filters [aria-pressed='true'],
.proposal form.row button {
  color: var(--color-on-brand);
  background: var(--color-primary);
}
.proposal form.row button {
  border-radius: var(--radius-control);
  align-self: stretch;
}
.recommend-link {
  margin-left: auto;
  color: var(--color-text);
  font-size: 0.78rem;
}
.proposal ul {
  padding: 0;
  list-style: none;

  scrollbar-width: thin;
  overflow: auto;
  margin: 0;
}
.proposal li > button {
  display: flex;
  align-items: center;
  gap: 0.65rem;
  width: 100%;
  text-align: left;
  border: 0;
  border-radius: 0;
  border-bottom: 1px solid var(--color-border);
  background: transparent;
  padding: 0.7rem 0.25rem;
}
.proposal li > button:not(:disabled):hover {
  background: var(--color-secondary);
}
.place-copy {
  grid-template-columns: minmax(0, 1fr);
  flex: 1;
  min-width: 0;
  display: grid;
  gap: 0.2rem;
}
.place-title {
  min-width: 0;
  display: flex;
  align-items: center;
  gap: 0.4rem;
}
.place-title small {
  flex: none;
}
.place-copy b,
.place-copy > small {
  white-space: nowrap;
  overflow: hidden;
  text-overflow: ellipsis;
}
.place-copy b {
  color: var(--color-heading);
}
.place-copy small {
  font-size: 0.78rem;
  color: var(--color-text);
}
.action {
  flex: none;
  text-align: center;
  width: 4rem;
  padding: 0.32rem 0;
  border: 1px solid var(--color-border);
  border-radius: var(--radius-pill);
  font-size: 0.8rem;
}
.proposal li > button:disabled {
  opacity: 1;
}
button:disabled .action {
  background: var(--color-background-soft);
  border-color: var(--color-background-soft);
}
.proposal .thumb {
  background: var(--color-background-soft);
  color: var(--color-text);

  width: 3rem;
  height: 3rem;
  flex: none;
  border-radius: var(--radius-control);
}
.proposal .thumb :deep(svg) {
  width: 48%;
  height: 48%;
}
@media (max-width: 760px) {
  .proposal {
    position: static;
  }
}
.submit-place {
  display: grid;
  gap: 8px;
  margin-top: 12px;
}
.submit-place button {
  background: var(--color-primary);
  color: var(--color-on-brand);
  border: none;
  padding: 12px;
  border-radius: 10px;
  overflow-wrap: anywhere;
}
.proposal li button[aria-pressed='true'] {
  background: var(--sky);
}
.proposal input {
  padding: 10px;
  border: 1px solid var(--color-border);
  border-radius: 10px;
}

.results {
  flex: 1;
  min-height: 0;
  overflow: auto;
  overscroll-behavior: contain;
  scrollbar-width: thin;
}
.proposal > :not(.results) {
  flex-shrink: 0;
}
.proposal .filters {
  margin-top: 0;
  flex-wrap: nowrap;
  overflow-x: auto;
  white-space: nowrap;
}
.proposal .filters button {
  flex: 1;
}
.proposal .pagination {
  display: flex;
  align-items: center;
  justify-content: center;
  gap: 12px;
  margin: 4px 0;
  font-size: 0.84rem;
}
.pagination button,
.selection button {
  color: var(--color-primary);
  background: var(--color-secondary);
  border: none;
  padding: 6px 10px;
  border-radius: 18px;
}
.selection {
  display: flex;
  align-items: center;
  gap: 6px;
  overflow-x: auto;
  height: 52px;
  white-space: nowrap;
  scrollbar-width: thin;
  border-top: 1px solid var(--color-border);
  font-size: 0.82rem;
}
.selection small {
  color: var(--ink-muted);
}
.submit-place {
  margin-top: 0;
}
.submit-place button:disabled {
  opacity: 0.5;
}
.proposal li button[aria-pressed='true'] .action {
  background: var(--color-primary);
  color: var(--color-on-brand);
}
.proposal [role='alert'] {
  font-size: 0.85rem;
  color: var(--color-primary);
}
@media (max-height: 500px) {
  .proposal {
    height: 390px;
  }
}
</style>
