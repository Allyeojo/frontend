<script setup>
import { onMounted, ref, watch } from 'vue'
import PlannerPlaceRow from './PlannerPlaceRow.vue'
const props = defineProps({
  target: Object,
  places: Array,
  region: Object,
  filters: Array,
  busy: Boolean,
  loading: Boolean,
  error: String,
  searchTerm: String,
  searchPage: Number,
  hasMore: Boolean,
  canAdd: Boolean,
})
const filter = defineModel('filter', { type: String, required: true })
const query = defineModel('query', { type: String, required: true })
defineEmits(['close', 'search', 'reset', 'pick'])
const back = ref(null)
const list = ref(null)
onMounted(() => back.value.focus({ preventScroll: true }))
watch(
  () => [filter.value, props.searchPage, props.searchTerm, props.places],
  () => {
    list.value.scrollTop = 0
  },
)
</script>
<template>
  <section class="place-drawer" aria-label="장소 찾기" @keydown.esc.stop="$emit('close')">
    <header>
      <button ref="back" type="button" class="back" @click="$emit('close')">← 내 일정</button>
      <h2>{{ target ? '장소 교체' : '장소 담기' }}</h2>
      <small>{{ region.label }}</small>
    </header>
    <p v-if="target" class="context">
      <strong>{{ target.name }}</strong> 대신 방문할 장소를 선택하세요.
    </p>
    <form @submit.prevent="$emit('search', 1)">
      <input
        aria-label="장소 검색"
        type="search"
        v-model="query"
        placeholder="장소명 또는 키워드"
        maxlength="100"
      />
      <button type="submit" :disabled="!region.id">검색</button>
    </form>
    <div class="chips" role="group" aria-label="장소 카테고리">
      <button
        v-for="category in filters"
        :key="category"
        :aria-pressed="filter === category"
        @click="filter = category"
      >
        {{ category }}
      </button>
    </div>
    <button v-if="searchTerm" class="back" @click="$emit('reset')">
      검색 해제 · {{ searchTerm }} ×
    </button>
    <p v-if="error" role="alert">{{ error }}</p>
    <p role="status">{{ loading ? '후보를 찾고 있어요…' : '추천 장소 ' + places.length + '곳' }}</p>
    <div class="candidate-list" ref="list">
      <PlannerPlaceRow
        v-for="place in places"
        :key="place.id"
        :place="place"
        :category="place.category"
        :locality="region.label"
        :target="target"
        :busy="busy"
        :can-add="canAdd"
        @pick="$emit('pick', place)"
      />
      <p v-if="!places.length && !loading">
        {{
          region.id
            ? '조건에 맞는 후보가 없어요. 다른 키워드로 검색해 보세요.'
            : '여행 지역을 선택해 주세요.'
        }}
      </p>
    </div>
    <div v-if="searchTerm && (hasMore || searchPage > 1)" class="pages">
      <button :disabled="searchPage === 1 || loading" @click="$emit('search', searchPage - 1)">
        이전
      </button>
      <span>{{ searchPage }}페이지</span>
      <button :disabled="!hasMore || loading" @click="$emit('search', searchPage + 1)">다음</button>
    </div>
  </section>
</template>
<style scoped>
.place-drawer {
  display: grid;
  gap: 0.75rem;
  min-width: 0;
}
header,
form,
.chips,
.pages {
  display: flex;
  gap: 0.5rem;
  align-items: center;
}
header {
  justify-content: space-between;
}
h2 {
  font-size: 1.15rem;
  font-weight: 750;
}
small,
p {
  font-size: 0.85rem;
  color: var(--ink-muted);
}
.context {
  padding: 0.65rem;
  background: var(--sky);
  border-radius: var(--radius-control);
}
form input {
  min-width: 0;
  flex: 1;
  padding: 0.65rem;
  border: 1px solid var(--color-border);
  border-radius: var(--radius-control);
}
button {
  background: var(--color-background);
  border: 1px solid var(--color-border);
  color: var(--color-primary);
  border-radius: var(--radius-pill);
  padding: 0.45rem 0.7rem;
  cursor: pointer;
  font-weight: 650;
  font-size: 0.83rem;
}
button:disabled {
  opacity: 0.55;
  cursor: default;
}
.back {
  background: var(--cloud);
  justify-self: start;
}
form button,
button[aria-pressed='true'] {
  background: var(--color-primary);
  color: var(--paper);
}
.chips {
  flex-wrap: wrap;
  gap: 0.35rem;
}
.candidate-list {
  container-type: inline-size;
  overflow-y: auto;
  scrollbar-width: thin;
  max-height: clamp(16rem, calc(100dvh - 510px), 42rem);
}
.pages {
  justify-content: center;
}
@media (max-width: 1024px) {
  .candidate-list {
    max-height: 54dvh;
  }
}
@media (prefers-reduced-motion: no-preference) {
  .place-drawer {
    animation: enter 0.18s ease-out;
  }
  @keyframes enter {
    from {
      opacity: 0.4;
      transform: translateX(0.5rem);
    }
  }
}
</style>
