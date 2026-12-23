<template>
  <div class="container detail">
    <PageSection title="여행 커뮤니티">
      <RouterLink class="back-link" :to="back"><TravelIcon name="뒤로" /> 글 목록</RouterLink>
      <RequestState v-if="loading || issue" :loading="loading" :error="issue" @retry="load" />
      <template v-else-if="post">
        <article class="panel post">
          <small class="meta">
            <span class="topic-chip"><TravelIcon :name="post.category" /> {{ post.category }}</span>
            <span v-if="post.region"><TravelIcon name="관광지" /> {{ regionName }}</span>
            <strong v-if="post.acceptedCommentId" class="resolved"
              ><TravelIcon name="채택" /> 해결됨</strong
            >
          </small>
          <h2>{{ post.title }}</h2>
          <div class="byline">
            <span class="avatar"><TravelIcon name="사용자" /></span>
            <div>
              <strong>{{ authorLabel(post) }}</strong>
              <small class="meta">
                <time :datetime="post.createdAt">{{ dateLabel(post.createdAt, post.legacy) }}</time>
                <span v-if="post.updatedAt">수정됨</span>
              </small>
            </div>
          </div>
          <p class="prose">{{ post.body }}</p>
          <BaseAlert v-if="actionIssue" variant="error">{{ actionIssue }}</BaseAlert>
          <div class="post-actions">
            <BaseButton
              variant="secondary"
              :aria-pressed="post.liked"
              :disabled="busy || commentBusy"
              @click="likePost"
            >
              <TravelIcon name="좋아요" /> 좋아요 {{ post.likeCount }}
            </BaseButton>
            <template v-if="post.mine">
              <RouterLink :to="{ name: 'qna-edit', params: { id: post.id }, query: back.query }"
                ><TravelIcon name="작성" /> 글 수정</RouterLink
              >
              <BaseButton variant="secondary" :disabled="busy || commentBusy" @click="remove"
                ><TravelIcon name="삭제" /> 글 삭제</BaseButton
              >
            </template>
          </div>
        </article>
        <CommunityComments
          :post="post"
          :comments="comments"
          :disabled="busy"
          @updated="apply"
          @busy="commentBusy = $event"
        />
      </template>
    </PageSection>
  </div>
</template>

<script setup>
import { computed, onMounted, ref } from 'vue'
import { useRoute, useRouter } from 'vue-router'
import PageSection from '@/components/layout/PageSection.vue'
import BaseAlert from '@/components/common/BaseAlert.vue'
import BaseButton from '@/components/common/BaseButton.vue'
import RequestState from '@/components/common/RequestState.vue'
import TravelIcon from '@/components/explore/TravelIcon.vue'
import CommunityComments from './CommunityComments.vue'
import { communityApi } from '@/services/communityApi'
import { travelApi } from '@/services/travelApi'
import { authorLabel, dateLabel, listQuery } from './options'

const route = useRoute()
const router = useRouter()
const back = computed(() => ({ name: 'qna', query: listQuery(route.query) }))
const post = ref(null)
const comments = ref([])
const regions = ref([])
const regionName = computed(() => {
  const id = post.value?.region
  return regions.value.find((region) => region.id === id)?.label || id
})
const loading = ref(true)
const issue = ref('')
const actionIssue = ref('')
const busy = ref(false)
const commentBusy = ref(false)
function apply(detail) {
  post.value = detail.post
  comments.value = detail.comments
}
async function load() {
  loading.value = true
  issue.value = ''
  try {
    apply(await communityApi.post(route.params.id))
  } catch (failure) {
    issue.value = failure.status === 404 ? '게시글을 찾을 수 없어요.' : failure.message
  } finally {
    loading.value = false
  }
}
async function remove() {
  if (
    busy.value ||
    commentBusy.value ||
    !window.confirm('이 글과 댓글을 삭제할까요? 삭제하면 복구할 수 없어요.')
  )
    return
  busy.value = true
  actionIssue.value = ''
  try {
    await communityApi.deletePost(post.value.id)
    await router.replace(back.value)
  } catch (failure) {
    actionIssue.value = failure.message
  } finally {
    busy.value = false
  }
}
async function likePost() {
  if (busy.value || commentBusy.value) return
  busy.value = true
  actionIssue.value = ''
  try {
    apply(await communityApi.likePost(post.value.id, !post.value.liked))
  } catch (failure) {
    if (failure.status === 401)
      await router.push({ path: '/login', query: { next: route.fullPath } })
    else actionIssue.value = failure.message
  } finally {
    busy.value = false
  }
}
onMounted(() => {
  load()
  travelApi
    .options()
    .then((options) => {
      regions.value = options.regions
    })
    .catch(() => {})
})
</script>

<style scoped>
.detail {
  max-width: 58rem;
  padding-bottom: 5rem;
}
.detail :deep(h1) {
  font-size: clamp(1.35rem, 4vw, 1.75rem);
  margin-bottom: 0.85rem;
}
.back-link {
  display: inline-flex;
  align-items: center;
  gap: 0.35rem;
  padding: 0.3rem 0;
  color: #425e7c;
  font-size: 0.88rem;
  font-weight: 700;
}
.back-link svg {
  width: 1rem;
  height: 1rem;
}
.post {
  margin-block: 0.8rem 1rem;
  min-width: 0;
  border: 1px solid #d6e3f1;
  border-radius: 1rem;
  padding: clamp(1rem, 3.7vw, 1.85rem);
}
.post h2,
.prose {
  overflow-wrap: anywhere;
}
.post h2 {
  font-size: clamp(1.35rem, 4.5vw, 1.8rem);
  letter-spacing: -0.035em;
  margin: 0.55rem 0 0.8rem;
}
.prose {
  white-space: pre-wrap;
  margin-block: 1.25rem;
  padding-top: 1rem;
  border-top: 1px solid #edf1f6;
  line-height: 1.75;
}
.meta,
.post-actions,
.byline {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  gap: 0.4rem 0.7rem;
}
.meta {
  color: #536c87;
  font-size: 0.78rem;
}
.meta span,
.meta strong,
.post-actions :is(button, a) {
  display: inline-flex;
  align-items: center;
  gap: 0.35rem;
}
.meta svg,
.post-actions svg {
  width: 0.95rem;
  height: 0.95rem;
}
.topic-chip {
  padding: 0.25rem 0.46rem;
  border-radius: 0.4rem;
  background: #eaf2fc;
  color: #315783;
  font-weight: 700;
}
.resolved {
  color: #206955;
}
.byline {
  color: var(--color-heading);
  font-size: 0.86rem;
}
.avatar {
  display: grid;
  place-items: center;
  border-radius: 50%;
  width: 2.05rem;
  height: 2.05rem;
  flex: none;
  background: #ecf3fc;
  color: #365982;
}
.post-actions :is(button, a) {
  font-size: 0.85rem;
}
.post-actions button[aria-pressed='true'] {
  background: var(--color-primary);
  color: var(--color-on-brand);
}
</style>
