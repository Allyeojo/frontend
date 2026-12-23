<template>
  <section class="community day1-scope" aria-labelledby="community-title">
    <header class="dashboard-bar community-header">
      <h1 id="community-title">여행 커뮤니티</h1>
      <RouterLink class="write-link" :to="{ name: 'qna-new', query: filters }">
        <TravelIcon name="작성" /> 글 쓰기
      </RouterLink>
    </header>

    <div class="board">
      <aside class="board-nav">
        <nav aria-label="여행 토픽">
          <h2>토픽</h2>
          <div class="nav-items">
            <button
              v-for="[category, label, icon] in topics"
              :key="category"
              type="button"
              :aria-pressed="!filters.activity && (filters.category || '') === category"
              @click="change({ category, activity: undefined })"
            >
              <span class="topic-icon"><TravelIcon :name="icon" /></span>
              {{ label }}
              <TravelIcon class="nav-arrow" name="다음" />
            </button>
          </div>
        </nav>
        <nav aria-label="내 활동">
          <h2>내 활동</h2>
          <div class="nav-items">
            <button
              v-for="[activity, label, icon] in activities"
              :key="activity"
              type="button"
              :aria-pressed="filters.activity === activity"
              @click="change({ activity, category: undefined })"
            >
              <span class="topic-icon"><TravelIcon :name="icon" /></span>
              {{ label }}
              <TravelIcon class="nav-arrow" name="다음" />
            </button>
          </div>
        </nav>
      </aside>

      <section class="feed" :aria-label="feedTitle">
        <form class="feed-tools" @submit.prevent="change({ keyword: keyword.trim() })">
          <div class="search-box">
            <TravelIcon name="검색" />
            <input
              v-model="keyword"
              type="search"
              aria-label="검색어"
              maxlength="100"
              placeholder="제목·내용 검색"
            />
            <button type="submit">검색</button>
          </div>
          <label class="region-picker">
            <TravelIcon name="관광지" />
            <select
              aria-label="지역"
              :value="filters.region || ''"
              @change="change({ region: $event.target.value })"
            >
              <option value="">전체 지역</option>
              <option v-for="region in regions" :key="region.id" :value="region.id">
                {{ region.label }}
              </option>
            </select>
          </label>
        </form>
        <BaseAlert v-if="regionIssue" variant="error">
          지역 목록을 불러오지 못했어요.
          <BaseButton variant="secondary" @click="loadRegions">지역 다시 불러오기</BaseButton>
        </BaseAlert>

        <div class="feed-heading">
          <h2>
            {{ feedTitle }}
            <small v-if="!loading && !needsLogin && !issue">{{
              result.total.toLocaleString('ko-KR')
            }}</small>
          </h2>
          <div class="feed-sort" role="group" aria-label="정렬">
            <button
              type="button"
              :aria-pressed="(filters.sort || 'latest') === 'latest'"
              @click="change({ sort: undefined })"
            >
              <TravelIcon name="운영시간" /> 최신순
            </button>
            <button
              type="button"
              :aria-pressed="filters.sort === 'popular'"
              @click="change({ sort: 'popular' })"
            >
              <TravelIcon name="인기" /> 인기순
            </button>
          </div>
        </div>

        <div v-if="needsLogin" class="state-box">
          <p>로그인하면 내가 쓴 글과 댓글 단 글을 볼 수 있어요.</p>
          <RouterLink class="primary-link" :to="{ path: '/login', query: { next: route.fullPath } }"
            >로그인</RouterLink
          >
        </div>
        <RequestState
          v-else-if="loading || issue || !result.posts.length"
          :loading="loading"
          :error="issue"
          :empty="!result.posts.length"
          :empty-title="emptyTitle"
          :empty-text="
            filtered
              ? '검색어를 바꾸거나 필터를 초기화해 보세요.'
              : filters.activity
                ? ''
                : '여행 이야기를 먼저 남겨 보세요.'
          "
          @retry="load()"
        >
          <BaseButton v-if="filtered" variant="secondary" @click="clearFilters"
            >필터 초기화</BaseButton
          >
        </RequestState>
        <template v-else>
          <ul class="posts" aria-label="게시글 목록">
            <li v-for="post in result.posts" :key="post.id">
              <RouterLink
                class="post-row"
                :to="{ name: 'qna-detail', params: { id: post.id }, query: filters }"
              >
                <div class="tags">
                  <span class="post-topic"
                    ><TravelIcon :name="post.category" /> {{ post.category }}</span
                  >
                  <span v-if="post.region" class="with-icon"
                    ><TravelIcon name="관광지" /> {{ regionName(post.region) }}</span
                  >
                  <strong v-if="post.acceptedCommentId" class="resolved with-icon"
                    ><TravelIcon name="채택" /> 해결됨</strong
                  >
                </div>
                <h3>{{ post.title }}</h3>
                <div class="post-foot">
                  <div class="meta">
                    <span>{{ authorLabel(post) }}</span
                    ><time :datetime="post.createdAt">{{
                      dateLabel(post.createdAt, post.legacy)
                    }}</time>
                  </div>
                  <div class="metrics">
                    <span class="with-icon"
                      ><TravelIcon name="여행담" /><span
                        ><span class="sr-only">댓글 </span>{{ post.commentCount }}</span
                      ></span
                    >
                    <span class="with-icon"
                      ><TravelIcon name="좋아요" /><span
                        ><span class="sr-only">좋아요 </span>{{ post.likeCount }}</span
                      ></span
                    >
                    <TravelIcon class="post-arrow" name="다음" />
                  </div>
                </div>
              </RouterLink>
            </li>
          </ul>
          <PageControls
            v-if="result.total > result.size"
            :page="result.page"
            :size="result.size"
            :total-count="result.total"
            @change="(page) => change({ page: String(page) })"
          />
        </template>
      </section>
    </div>
  </section>
</template>

<script setup>
import { computed, onMounted, ref, watch } from 'vue'
import { useRoute, useRouter } from 'vue-router'
import TravelIcon from '@/components/explore/TravelIcon.vue'
import BaseAlert from '@/components/common/BaseAlert.vue'
import BaseButton from '@/components/common/BaseButton.vue'
import PageControls from '@/components/common/PageControls.vue'
import RequestState from '@/components/common/RequestState.vue'
import { communityApi } from '@/services/communityApi'
import { travelApi } from '@/services/travelApi'
import { authorLabel, categories, dateLabel, listQuery } from './options'

const route = useRoute()
const router = useRouter()
const filters = computed(() => listQuery(route.query))
const keyword = ref('')
const loading = ref(true)
const issue = ref('')
const needsLogin = ref(false)
const result = ref({ posts: [] })
const regions = ref([])
const regionIssue = ref(false)
const filtered = computed(
  () => !!(filters.value.keyword || filters.value.region || filters.value.category),
)
const topics = [
  ['', '전체 글', '전체'],
  ...categories.map((category) => [category, category, category]),
]
const activities = [
  ['posts', '내가 쓴 글', '내글'],
  ['comments', '댓글 단 글', '여행담'],
]
const feedTitle = computed(
  () =>
    activities.find(([key]) => key === filters.value.activity)?.[1] ||
    filters.value.category ||
    '전체 글',
)
const emptyTitle = computed(() => {
  if (filtered.value) return '검색 조건에 맞는 글이 없어요'
  if (filters.value.activity === 'posts') return '아직 내가 쓴 글이 없어요'
  if (filters.value.activity === 'comments') return '아직 댓글 단 글이 없어요'
  return '아직 게시글이 없어요'
})
const regionName = (id) => regions.value.find((region) => region.id === id)?.label || id
let request

async function loadRegions() {
  regionIssue.value = false
  try {
    regions.value = (await travelApi.options()).regions
  } catch {
    regionIssue.value = true
  }
}
async function load() {
  request?.abort()
  const controller = (request = new AbortController())
  issue.value = ''
  needsLogin.value = false
  loading.value = true
  try {
    const response = await communityApi.posts(filters.value, controller.signal)
    if (!controller.signal.aborted) result.value = response
  } catch (failure) {
    if (!controller.signal.aborted) {
      if (failure.status === 401) needsLogin.value = true
      else issue.value = failure.message
    }
  } finally {
    if (!controller.signal.aborted) loading.value = false
  }
}
function change(next) {
  const query = listQuery({ ...filters.value, page: undefined, ...next })
  if (JSON.stringify(query) === JSON.stringify(filters.value)) return load()
  return router.push({ name: 'qna', query })
}
function clearFilters() {
  return router.push({ name: 'qna', query: { activity: filters.value.activity } })
}
watch(
  filters,
  (value, _, cleanup) => {
    keyword.value = value.keyword || ''
    load()
    cleanup(() => request?.abort())
  },
  { immediate: true },
)
onMounted(loadRegions)
</script>

<style scoped>
.community-header {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: var(--space-3);
  margin-bottom: var(--space-4);
}
.community h1,
.community h2 {
  color: var(--color-heading);
  letter-spacing: -0.04em;
}
.write-link {
  display: inline-flex;
  align-items: center;
  gap: 0.4rem;
  background: var(--color-primary);
  color: var(--color-on-brand);
  font-weight: 650;
  padding: 10px 17px;
  border-radius: var(--radius-pill);
  white-space: nowrap;
}
.write-link:hover {
  filter: brightness(0.96);
}
.community svg {
  width: 1rem;
  height: 1rem;
  flex: none;
}
.board {
  display: grid;
  grid-template-columns: 13rem minmax(0, 1fr);
  align-items: start;
  gap: var(--space-6);
}
.board-nav,
.feed,
.feed-tools,
.search-box,
.region-picker {
  min-width: 0;
}
.board-nav nav + nav {
  border-top: 1px solid var(--color-border);
  margin-top: var(--space-4);
  padding-top: var(--space-4);
}
#main-content .board-nav h2 {
  font-size: 0.875rem;
  color: var(--ink-muted);
  margin: 0 var(--space-3) var(--space-3);
}
.nav-items {
  display: grid;
  gap: 0.25rem;
}
.community button {
  font: inherit;
  cursor: pointer;
}
.nav-items button,
.feed-sort button,
.search-box button {
  display: flex;
  align-items: center;
  gap: 0.5rem;
  background: transparent;
  color: var(--color-text);
  font-size: 0.875rem;
  border: 0;
  border-radius: var(--radius-pill);
  padding: 7px 16px;
  white-space: nowrap;
  min-height: var(--control-min-size);
}
.topic-icon {
  display: inline-flex;
}
.nav-items .nav-arrow {
  margin-inline-start: auto;
  width: 0.75rem;
}
.nav-items button:hover,
.feed-sort button:hover,
.search-box button:hover,
.post-row:hover,
.post-row:focus-visible {
  background: var(--color-secondary);
}
.nav-items [aria-pressed='true'],
.feed-sort [aria-pressed='true'] {
  color: var(--color-primary);
  background: var(--color-background);
  font-weight: 700;
}
.feed-tools {
  display: grid;
  grid-template-columns: minmax(0, 1fr) auto;
  gap: var(--space-3);
}
.search-box,
.region-picker {
  display: flex;
  align-items: center;
  gap: 0.5rem;
  padding: 0 14px;
  min-height: var(--control-min-size);
  background: var(--color-background);
  color: var(--color-text);
  border: 1px solid var(--color-border);
  border-radius: var(--radius-pill);
}
.search-box {
  padding-right: 0.25rem;
}
.search-box:focus-within,
.region-picker:focus-within {
  border-color: var(--color-primary);
}
.search-box input,
.region-picker select {
  flex: 1;
  min-width: 0;
  font: inherit;
  font-size: 0.875rem;
  background: none;
  color: var(--color-text);
  border: 0;
  padding: 0;
  outline: none;
  min-height: var(--control-min-size);
}
.search-box button {
  color: var(--color-primary);
  font-weight: 700;
  min-height: 0;
}
.feed-heading,
.feed-sort {
  display: flex;
  align-items: center;
  flex-wrap: wrap;
}
.feed-heading {
  justify-content: space-between;
  gap: 0.5rem;
  padding-block: var(--space-4) var(--space-3);
  border-bottom: 1px solid var(--color-border);
}
.feed-heading h2 {
  font-size: 1.05rem;
}
.feed-heading small {
  font-size: 0.875rem;
  color: var(--ink-muted);
  margin-left: 0.25rem;
}
.feed :deep(.state-box) {
  background: none;
  border: 0;
  border-radius: 0;
  box-shadow: none;
  margin: 0;
  color: var(--ink-muted);
}
.feed :deep(.state-box h2) {
  font-size: 1.05rem;
}
.posts {
  list-style: none;
  margin: 0;
  padding: 0;
}
.posts li + li {
  border-top: 1px solid var(--color-border);
}
.post-row {
  display: grid;
  gap: 0.46rem;
  padding: var(--space-4) 0;
  text-decoration: none;
  color: var(--color-heading);
}
.post-row h3 {
  margin: 0;
  font-size: 1.08rem;
  font-weight: 760;
  letter-spacing: -0.025em;
  overflow-wrap: anywhere;
}
.tags,
.meta,
.metrics,
.post-foot,
.with-icon {
  display: flex;
  align-items: center;
}
.tags,
.meta,
.post-foot {
  flex-wrap: wrap;
}
.tags {
  gap: 0.32rem 0.62rem;
  font-size: 0.75rem;
  color: var(--ink-muted);
}
.post-topic {
  display: inline-flex;
  align-items: center;
  gap: 0.25rem;
  padding: 0.18rem 0.44rem;
  border-radius: var(--radius-control);
  color: var(--color-primary);
  background: var(--color-secondary);
  font-weight: 700;
}
.post-topic svg {
  width: 0.82rem;
  height: 0.82rem;
}
.with-icon {
  gap: 0.24rem;
}
.resolved {
  color: var(--stamp-green);
}
.post-foot {
  justify-content: space-between;
  gap: 0.4rem 0.8rem;
  color: var(--ink-muted);
  font-size: 0.78rem;
}
.meta,
.metrics {
  gap: 0.55rem;
}
.meta span {
  overflow-wrap: anywhere;
}
.meta time {
  white-space: nowrap;
}
.post-arrow {
  opacity: 0.67;
  width: 0.72rem;
}
.feed > :deep(.pagination) {
  padding: 0.65rem;
}

@media (max-width: 760px) {
  .board {
    grid-template-columns: minmax(0, 1fr);
    gap: var(--space-4);
  }
  .board-nav nav {
    display: flex;
    align-items: center;
    gap: 0.5rem;
  }
  #main-content .board-nav h2 {
    margin: 0;
    flex: none;
  }
  .board-nav nav + nav {
    margin-top: 0.5rem;
    padding-top: 0.5rem;
  }
  .nav-items {
    display: flex;
    flex-wrap: wrap;
  }
  .nav-items button,
  .feed-sort button,
  .search-box button {
    padding-inline: 0.6rem;
    gap: 0.25rem;
  }
  .nav-arrow,
  .post-arrow {
    display: none;
  }
}
@media (max-width: 480px) {
  .feed :deep(.state-box) {
    min-height: 12rem;
    padding-inline: var(--space-3);
  }
  .feed-tools {
    grid-template-columns: minmax(0, 1fr);
  }
  .region-picker {
    justify-self: start;
  }
  .board-nav nav {
    display: block;
  }
  #main-content .board-nav h2 {
    margin-bottom: 0.25rem;
  }
  .nav-items button {
    padding-inline: 0.5rem;
  }
  .community-header {
    margin-bottom: 20px;
  }
  .write-link {
    font-size: 13px;
    padding-inline: var(--space-3);
  }
  .write-link svg {
    display: none;
  }
}
</style>
