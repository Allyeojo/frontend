<script setup>
import { ref, computed } from 'vue'
import { useRoute } from 'vue-router'
import RequestState from '@/components/common/RequestState.vue'
import TravelIcon from '@/components/explore/TravelIcon.vue'
import TripCover from './TripCover.vue'
import { usePersonalPlans } from './personal'
import './personal.css'
const { plans, error, loading, load } = usePersonalPlans()
const route = useRoute()
const filters = ['전체 일정', '여행 예정', '날짜 미정', '지난 여행']
const filter = ref('전체 일정'),
  keyword = ref('')
const upcoming = computed(
  () =>
    plans.value
      .filter((t) => ['여행 중', '여행 예정'].includes(t.status))
      .sort((a, b) => a.plan.startDate.localeCompare(b.plan.startDate))[0],
)
const shown = computed(() =>
  plans.value.filter((t) => {
    const match =
      filter.value === filters[0] ||
      filter.value === t.status ||
      (filter.value === '여행 예정' && t.status === '여행 중')
    return (
      match &&
      [t.plan.name, t.region, ...t.places.map((p) => p.name)].some((text) =>
        text.toLowerCase().includes(keyword.value.trim().toLowerCase()),
      )
    )
  }),
)
function resetFilters() {
  keyword.value = ''
  filter.value = filters[0]
}
</script>
<template>
  <section class="personal">
    <header class="dashboard-bar">
      <h1>내 여행</h1>
      <RouterLink class="action primary new-room" to="/explore">＋ 새 일정 만들기</RouterLink>
    </header>
    <p v-if="route.query.deleted" role="status">일정을 삭제했어요.</p>
    <RequestState
      v-if="loading || error || !plans.length"
      :loading="loading"
      :error="error"
      :empty="!plans.length"
      empty-title="아직 저장한 여행이 없어요"
      empty-text="여행 탐색에서 가고 싶은 장소를 담아 첫 일정을 만들어 보세요."
      @retry="load"
      ><RouterLink class="action primary" to="/explore">여행 탐색하기 →</RouterLink></RequestState
    >
    <template v-else>
      <RouterLink
        v-if="upcoming && filter === filters[0] && !keyword.trim()"
        :to="upcoming.link"
        class="featured surface"
      >
        <TripCover :place="upcoming.cover" />
        <!-- <div class="intro">
          <div class="line">
            <strong>{{ upcoming.status === '여행 중' ? '지금 여행 중' : '다가오는 여행' }}</strong
            ><b class="badge">{{ upcoming.badge }}</b>
          </div>
          <h2>{{ upcoming.plan.name }}</h2>
          <p>{{ upcoming.period }} · {{ upcoming.duration }}</p>
          <p class="route">
            {{
              upcoming.places
                .slice(0, 3)
                .map((p) => p.name)
                .join(' → ')
            }}{{ upcoming.places.length > 3 ? ' 외 ' + (upcoming.places.length - 3) + '곳' : '' }}
          </p>
          <span class="more">일정 보기 →</span>
        </div> -->
      </RouterLink>
      <div class="tools">
        <div class="line" role="group" aria-label="여행 시기">
          <button
            v-for="f in filters"
            :key="f"
            class="action"
            :aria-pressed="filter === f"
            @click="filter = f"
          >
            {{ f }}
          </button>
        </div>
        <label
          ><TravelIcon name="검색" /><input
            type="search"
            v-model="keyword"
            placeholder="일정명, 지역, 장소 검색"
            aria-label="일정 검색"
        /></label>
      </div>
      <div v-if="shown.length" class="cards">
        <article v-for="t in shown" :key="t.plan.id" class="surface">
          <RouterLink :to="t.link" class="card-link">
            <TripCover :place="t.cover" />
            <div class="intro">
              <div class="line">
                <span class="badge">{{ t.region }}</span
                ><small>{{ t.status }}</small>
              </div>
              <h2>{{ t.plan.name }}</h2>
              <p>{{ t.period }} · {{ t.places.length }}곳</p>
            </div></RouterLink
          >
          <footer>
            <RouterLink :to="{ name: 'explore', query: { planId: t.plan.id } }"
              >일정 수정</RouterLink
            ><RouterLink class="more" :to="t.link">상세 보기 →</RouterLink>
          </footer>
        </article>
      </div>
      <RequestState
        v-else
        empty
        empty-title="조건에 맞는 여행이 없어요"
        empty-text="다른 기간이나 검색어를 선택해 보세요."
        ><button class="action" @click="resetFilters()">전체 일정 보기</button></RequestState
      >
    </template>
  </section>
</template>
<style scoped>
.featured {
  display: grid;
  grid-template-columns: 40% minmax(0, 1fr);
  margin: var(--space-6) 0;
}
.featured .intro {
  padding: clamp(1rem, 3vw, 2rem);
}
.featured h2 {
  font-size: clamp(1.35rem, 2vw, 1.75rem);
}
.featured .more {
  margin-top: var(--space-3);
  display: block;
}
.route {
  margin-top: 0.5rem;
}
.intro {
  padding: var(--space-4) var(--space-6);
}
.intro h2 {
  margin: 0.4rem 0;
  font-size: 1.2rem;
}
.intro p,
small {
  color: var(--ink-muted);
  font-size: 0.875rem;
}
.tools,
footer {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: var(--space-3);
  flex-wrap: wrap;
}
.tools {
  margin: var(--space-6) 0 var(--space-4);
}
.tools label {
  display: flex;
  align-items: center;
  gap: 0.5rem;
  background: var(--color-background);
  border: 1px solid var(--color-border);
  border-radius: var(--radius-pill);
  min-height: var(--control-min-size);
  padding: 0 var(--space-4);
  max-width: 100%;
}
.tools svg {
  width: 1rem;
}
.tools input {
  font: inherit;
  min-width: 0;
  border: 0;
  outline: 0;
  background: none;
}
.tools label:focus-within {
  border-color: var(--color-primary);
}
.cards {
  display: grid;
  grid-template-columns: repeat(2, minmax(0, 1fr));
  gap: var(--space-4);
}
.cards article {
  display: flex;
  flex-direction: column;
}
.card-link {
  flex: 1;
}
.card-link .cover {
  height: clamp(9rem, 14vw, 13rem);
}
footer {
  border-top: 1px solid var(--color-border);
  padding: var(--space-3) var(--space-6);
  font-size: 0.875rem;
}
.more,
strong {
  color: var(--color-primary);
  font-weight: 700;
}
.featured:hover,
.cards article:hover {
  box-shadow: var(--lift);
}
@media (max-width: 700px) {
  .featured,
  .cards {
    grid-template-columns: 1fr;
  }
  .featured .cover {
    height: 10rem;
  }
  .tools label {
    width: 100%;
  }
  .tools input {
    flex: 1;
  }
}
</style>
