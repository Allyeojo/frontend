<template>
  <div class="container editor">
    <PageSection :title="editing ? '글 수정' : '글 쓰기'">
      <RequestState
        v-if="loading || loadIssue"
        :loading="loading"
        :error="loadIssue"
        @retry="load"
      />
      <form v-else class="panel post-form" @submit.prevent="submit">
        <BaseAlert v-if="issue" variant="error">{{ issue }}</BaseAlert>
        <BaseAlert v-if="restored"
          >로그인 전에 작성한 글을 복구했어요. 확인한 뒤 등록해 주세요.</BaseAlert
        >
        <div class="options">
          <label
            >말머리
            <select v-model="input.category" required>
              <option v-for="category in categories" :key="category">{{ category }}</option>
            </select>
          </label>
          <label
            >지역 (선택)
            <select v-model="input.region" aria-label="지역 (선택)">
              <option value="">지역 선택 안 함</option>
              <option v-for="region in regions" :key="region.id" :value="region.id">
                {{ region.label }}
              </option>
              <option
                v-if="input.region && !regions.some((r) => r.id === input.region)"
                :value="input.region"
              >
                {{ input.region }}
              </option>
            </select>
          </label>
        </div>
        <BaseAlert v-if="regionIssue" variant="error">
          지역 목록을 불러오지 못했어요.
          <BaseButton variant="secondary" @click="loadRegions">지역 다시 불러오기</BaseButton>
        </BaseAlert>
        <BaseInput v-model="input.title" label="제목" maxlength="120" required />
        <label
          >내용
          <textarea v-model="input.body" rows="8" maxlength="5000" required />
        </label>
        <div class="actions">
          <RouterLink :to="back">취소</RouterLink>
          <BaseButton type="submit" :disabled="busy || !input.title.trim() || !input.body.trim()">
            <TravelIcon name="작성" /> {{ busy ? '저장 중…' : editing ? '수정 저장' : '글 등록' }}
          </BaseButton>
        </div>
      </form>
      <RouterLink v-if="loadIssue" :to="back">← 돌아가기</RouterLink>
    </PageSection>
  </div>
</template>

<script setup>
import { computed, onMounted, reactive, ref } from 'vue'
import { useRoute, useRouter } from 'vue-router'
import PageSection from '@/components/layout/PageSection.vue'
import BaseAlert from '@/components/common/BaseAlert.vue'
import BaseButton from '@/components/common/BaseButton.vue'
import BaseInput from '@/components/common/BaseInput.vue'
import RequestState from '@/components/common/RequestState.vue'
import TravelIcon from '@/components/explore/TravelIcon.vue'
import { communityApi } from '@/services/communityApi'
import { travelApi } from '@/services/travelApi'
import { useRoomSession } from '@/stores/roomSession'
import { clearLoginDraft, loginWithDraft, restoredLoginDraft } from '@/services/loginDraft'
import { categories, listQuery } from './options'

const route = useRoute()
const router = useRouter()
const account = useRoomSession()
const editing = computed(() => route.name === 'qna-edit')
const input = reactive({ category: '질문', region: '', title: '', body: '' })
const back = computed(() =>
  editing.value
    ? { name: 'qna-detail', params: { id: route.params.id }, query: listQuery(route.query) }
    : { name: 'qna', query: listQuery(route.query) },
)
const regions = ref([])
const regionIssue = ref(false)
const loading = ref(true)
const loadIssue = ref('')
const issue = ref('')
const busy = ref(false)
const restored = ref(false)

async function loadRegions() {
  regionIssue.value = false
  try {
    regions.value = (await travelApi.options()).regions
  } catch {
    regionIssue.value = true
  }
}
async function load() {
  loading.value = true
  loadIssue.value = ''
  try {
    const owner = account.member || (await account.restore())
    if (!owner) {
      await router.replace({ path: '/login', query: { next: route.fullPath } })
      return
    }
    if (editing.value) {
      const { post } = await communityApi.post(route.params.id)
      if (!post.mine) throw new Error('본인이 쓴 글만 수정할 수 있어요.')
      Object.assign(input, {
        category: post.category,
        region: post.region || '',
        title: post.title,
        body: post.body,
      })
    }
    const draft = restoredLoginDraft(route, owner.id)
    if (draft?.type === 'community-post') {
      Object.assign(input, draft.input)
      restored.value = true
    }
  } catch (failure) {
    loadIssue.value = failure.message
  } finally {
    loading.value = false
  }
}
async function submit() {
  if (busy.value || !input.title.trim() || !input.body.trim()) return
  const owner = account.member?.id
  busy.value = true
  issue.value = ''
  try {
    const { post } = await communityApi.savePost(editing.value ? route.params.id : null, input)
    clearLoginDraft(route, owner)
    await router.replace({
      name: 'qna-detail',
      params: { id: post.id },
      query: listQuery(route.query),
    })
  } catch (failure) {
    if (failure.status !== 401) issue.value = failure.message
    else {
      try {
        await loginWithDraft(router, route, owner, { type: 'community-post', input: { ...input } })
      } catch {
        issue.value = '이 브라우저에서 작성 중인 글을 보관할 수 없어요.'
      }
    }
  } finally {
    busy.value = false
  }
}
onMounted(() => {
  loadRegions()
  load()
})
</script>

<style scoped>
.editor {
  max-width: 48rem;
  padding-bottom: 5rem;
}
.post-form,
.post-form label {
  display: grid;
  gap: 0.45rem;
  min-width: 0;
}
.post-form {
  gap: 1rem;
  border: 1px solid #d6e3f1;
  border-top: 3px solid var(--color-primary);
  border-radius: 1rem;
  padding: clamp(1rem, 3.7vw, 1.85rem);
}
.post-form textarea {
  width: 100%;
}
.options,
.actions {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  gap: 0.75rem;
}
.post-form .actions {
  justify-content: flex-start;
}
.post-form .actions button {
  display: inline-flex;
  align-items: center;
  gap: 0.35rem;
}
.post-form .actions svg {
  width: 1rem;
  height: 1rem;
}
.options label {
  flex: 1 1 9rem;
}
</style>
