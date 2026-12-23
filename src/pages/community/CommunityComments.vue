<template>
  <section class="panel thread" aria-labelledby="community-comments">
    <h2 id="community-comments"><TravelIcon name="여행담" /> 댓글 {{ post.commentCount }}</h2>
    <p v-if="!groups.length">아직 댓글이 없어요. 첫 댓글을 남겨 보세요.</p>
    <ol v-else class="comments">
      <li v-for="group in groups" :key="group.root.id">
        <CommunityComment
          v-bind="commentProps(group.root)"
          @reply="start('reply', $event)"
          @edit="start('edit', $event)"
          @remove="remove"
          @select="select"
          @like="like"
        />
        <ol v-if="group.replies.length" class="replies" aria-label="답글">
          <li v-for="reply in group.replies" :key="reply.id">
            <CommunityComment
              v-bind="commentProps(reply)"
              @edit="start('edit', $event)"
              @remove="remove"
              @select="select"
              @like="like"
            />
          </li>
        </ol>
      </li>
    </ol>
    <div id="community-comment-root">
      <Teleport :to="editorTarget || '#community-comment-root'" :disabled="!editorTarget" defer>
        <form
          class="composer"
          :class="{ 'composer-inline': editorTarget }"
          @submit.prevent="submit"
        >
          <BaseAlert v-if="issue" variant="error">{{ issue }}</BaseAlert>
          <BaseAlert v-if="restored"
            >로그인 전 입력을 복구했어요. 확인한 뒤 등록해 주세요.</BaseAlert
          >
          <label
            >{{ label }}
            <textarea
              ref="field"
              v-model="body"
              :readonly="busy"
              rows="3"
              maxlength="1500"
              required
            />
          </label>
          <div class="composer-actions">
            <BaseButton v-if="mode !== 'new'" variant="secondary" :disabled="busy" @click="reset"
              >취소</BaseButton
            >
            <BaseButton type="submit" :disabled="busy || !body.trim()">
              {{
                busy
                  ? '저장 중…'
                  : mode === 'edit'
                    ? '댓글 수정 저장'
                    : mode === 'reply'
                      ? '답글 등록'
                      : '댓글 등록'
              }}
            </BaseButton>
          </div>
        </form>
      </Teleport>
    </div>
  </section>
</template>

<script setup>
import { computed, nextTick, onMounted, ref } from 'vue'
import { useRoute, useRouter } from 'vue-router'
import BaseAlert from '@/components/common/BaseAlert.vue'
import BaseButton from '@/components/common/BaseButton.vue'
import TravelIcon from '@/components/explore/TravelIcon.vue'
import CommunityComment from './CommunityComment.vue'
import { authorLabel } from './options'
import { communityApi } from '@/services/communityApi'
import { useRoomSession } from '@/stores/roomSession'
import { clearLoginDraft, loginWithDraft, restoredLoginDraft } from '@/services/loginDraft'

const props = defineProps({ post: Object, comments: Array, disabled: Boolean })
const emit = defineEmits(['updated', 'busy'])
const route = useRoute()
const router = useRouter()
const account = useRoomSession()
const body = ref('')
const mode = ref('new')
const target = ref(null)
const field = ref(null)
const pending = ref(false)
const busy = computed(() => pending.value || props.disabled)
const issue = ref('')
const restored = ref(false)
const label = computed(() =>
  mode.value === 'edit'
    ? '댓글 수정 내용'
    : mode.value === 'reply'
      ? authorLabel(target.value) + '님에게 답글'
      : '댓글 내용',
)
const editorTarget = computed(() => {
  if (
    !target.value ||
    !props.comments.some((comment) => comment.id === target.value.id && !comment.deleted)
  )
    return null
  return '#' + CSS.escape('comment-editor-' + target.value.id)
})
const groups = computed(() => {
  const roots = []
  const replies = new Map()
  const accepted = props.post.acceptedCommentId
  const acceptedFirst = (a, b) => Number(b.id === accepted) - Number(a.id === accepted)
  for (const comment of props.comments) {
    if (!comment.parentId) roots.push(comment)
    else {
      if (!replies.has(comment.parentId)) replies.set(comment.parentId, [])
      replies.get(comment.parentId).push(comment)
    }
  }
  const featuredRoot =
    props.comments.find((comment) => comment.id === accepted)?.parentId || accepted
  roots.sort((a, b) => Number(b.id === featuredRoot) - Number(a.id === featuredRoot))
  return roots.map((root) => ({ root, replies: (replies.get(root.id) || []).sort(acceptedFirst) }))
})
function commentProps(comment) {
  return {
    comment,
    busy: busy.value,
    accepted: props.post.acceptedCommentId === comment.id,
    canSelect: props.post.mine && props.post.category === '질문',
  }
}
function reset() {
  body.value = ''
  target.value = null
  mode.value = 'new'
  issue.value = ''
  restored.value = false
}
async function start(nextMode, comment) {
  if (busy.value) return
  if (body.value.trim() && !window.confirm('작성 중인 댓글을 지우고 다른 댓글을 편집할까요?'))
    return
  reset()
  mode.value = nextMode
  target.value = comment
  if (nextMode === 'edit') body.value = comment.body
  await nextTick()
  field.value?.focus()
}
async function act(write, onSuccess, onUnauthorized) {
  if (busy.value) return
  pending.value = true
  emit('busy', true)
  issue.value = ''
  try {
    emit('updated', await write())
    onSuccess?.()
  } catch (failure) {
    if (failure.status === 401 && onUnauthorized) {
      try {
        await onUnauthorized()
      } catch {
        issue.value = '이 브라우저에서 작성 중인 댓글을 보관할 수 없어요.'
      }
    } else issue.value = failure.message
  } finally {
    pending.value = false
    emit('busy', false)
  }
}
function submit() {
  if (!body.value.trim()) return
  const owner = account.member?.id ?? null
  const input = {
    type: 'community-comment',
    mode: mode.value,
    target: target.value?.id,
    body: body.value,
  }
  return act(
    () =>
      communityApi.saveComment(props.post.id, input.mode === 'edit' ? input.target : null, {
        body: input.body,
        parentId: input.mode === 'reply' ? input.target : null,
      }),
    () => {
      clearLoginDraft(route, owner)
      reset()
    },
    () => loginWithDraft(router, route, owner, input),
  )
}
function remove(comment) {
  if (busy.value || !window.confirm('이 댓글을 삭제할까요?')) return
  return act(
    () => communityApi.deleteComment(props.post.id, comment.id),
    () => {
      if (target.value?.id === comment.id) reset()
    },
  )
}
function select(comment) {
  return act(() =>
    communityApi.selectComment(
      props.post.id,
      comment.id === props.post.acceptedCommentId ? null : comment.id,
    ),
  )
}
function like(comment) {
  return act(
    () => communityApi.likeComment(props.post.id, comment.id, !comment.liked),
    undefined,
    () => router.push({ path: '/login', query: { next: route.fullPath } }),
  )
}
onMounted(async () => {
  if (!route.query.draft) return
  const path = route.fullPath
  try {
    const member = account.member || (await account.restore())
    if (route.fullPath !== path) return
    const input = restoredLoginDraft(route, member?.id)
    if (input?.type !== 'community-comment') return
    const original = props.comments.find(
      (comment) => comment.id === input.target && !comment.deleted,
    )
    body.value = input.body
    restored.value = true
    if (input.mode === 'new' || original) {
      target.value = original || null
      mode.value = input.mode
    } else issue.value = '이전 댓글이 삭제됐어요. 복구한 내용을 새 댓글로 등록할 수 있어요.'
  } catch {
    issue.value = '작성 중이던 댓글을 불러오지 못했어요.'
  }
})
</script>

<style scoped>
.thread {
  margin-bottom: 1rem;
  border: 1px solid #d6e3f1;
  border-radius: 1rem;
  padding: clamp(1rem, 3.7vw, 1.85rem);
}
.thread h2 {
  display: flex;
  align-items: center;
  gap: 0.4rem;
  margin: 0 0 0.6rem;
  font-size: 1.12rem;
}
.comments,
.replies {
  list-style: none;
  padding: 0;
  margin-block: 0;
}
.comments > li {
  padding-block: 0.2rem;
}
.comments > li + li {
  border-top: 1px solid #e6edf5;
}
.replies {
  margin-inline-start: clamp(0.85rem, 3vw, 1.85rem);
  padding-inline-start: clamp(0.25rem, 1vw, 0.65rem);
  border-inline-start: 2px solid #dce7f3;
}
.replies > li + li {
  border-top: 1px solid #edf2f8;
}
.composer {
  display: grid;
  gap: 0.65rem;
  border: 1px solid #dde8f4;
  border-radius: 0.7rem;
  padding: 0.75rem;
  margin-top: 0.9rem;
  background: #f6f9fd;
}
.composer-inline {
  margin: 0;
}
.composer label {
  display: grid;
  gap: 0.35rem;
  min-width: 0;
  font-size: 0.84rem;
  font-weight: 650;
}
.composer textarea {
  width: 100%;
  min-width: 0;
  padding: 0.55rem;
  resize: vertical;
}
.composer-actions {
  display: flex;
  flex-wrap: wrap;
  justify-content: flex-end;
  gap: 0.4rem;
}
@media (max-width: 480px) {
  .composer-actions {
    justify-content: flex-start;
  }
}
</style>
