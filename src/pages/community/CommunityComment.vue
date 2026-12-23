<template>
  <article class="comment" :class="{ accepted }">
    <p v-if="comment.deleted" class="removed">삭제된 댓글입니다</p>
    <template v-else>
      <span class="avatar"><TravelIcon name="사용자" /></span>
      <div class="comment-content">
        <header class="comment-head">
          <div class="byline">
            <strong>{{ authorLabel(comment) }}</strong>
            <time v-if="comment.createdAt" :datetime="comment.createdAt">
              {{ dateLabel(comment.createdAt, comment.legacy) }}
            </time>
            <span v-if="comment.updatedAt">수정됨</span>
            <span v-if="accepted" class="badge"><TravelIcon name="채택" /> 채택된 댓글</span>
          </div>
          <details
            v-if="comment.mine"
            ref="more"
            class="comment-more"
            @focusout="closeOutside"
            @keydown.esc.stop.prevent="closeMore"
          >
            <summary ref="moreButton" aria-label="댓글 옵션" title="댓글 옵션">
              <TravelIcon name="더보기" />
            </summary>
            <div class="option-list">
              <button type="button" :disabled="busy" @click="manage('edit')">
                <TravelIcon name="작성" /> 댓글 수정
              </button>
              <button type="button" class="remove" :disabled="busy" @click="manage('remove')">
                <TravelIcon name="삭제" /> 댓글 삭제
              </button>
            </div>
          </details>
        </header>
        <p class="comment-body">{{ comment.body }}</p>
        <div class="comment-actions">
          <button
            type="button"
            :aria-pressed="comment.liked"
            :disabled="busy"
            @click="$emit('like', comment)"
          >
            <TravelIcon name="좋아요" /> 좋아요 {{ comment.likeCount }}
          </button>
          <button
            v-if="!comment.parentId"
            type="button"
            :disabled="busy"
            @click="$emit('reply', comment)"
          >
            <TravelIcon name="답글" /> 답글
          </button>
          <button
            v-if="canSelect"
            class="accept"
            type="button"
            :disabled="busy"
            @click="$emit('select', comment)"
          >
            <TravelIcon name="채택" /> {{ accepted ? '채택 취소' : '채택' }}
          </button>
        </div>
        <div :id="'comment-editor-' + comment.id" class="inline-editor" />
      </div>
    </template>
  </article>
</template>

<script setup>
import { ref } from 'vue'
import { authorLabel, dateLabel } from './options'
import TravelIcon from '@/components/explore/TravelIcon.vue'

const props = defineProps({ comment: Object, accepted: Boolean, canSelect: Boolean, busy: Boolean })
const emit = defineEmits(['reply', 'edit', 'remove', 'select', 'like'])
const more = ref(null)
const moreButton = ref(null)

function closeMore() {
  more.value.open = false
  moreButton.value?.focus()
}
function closeOutside(event) {
  if (more.value && !more.value.contains(event.relatedTarget)) more.value.open = false
}
function manage(action) {
  closeMore()
  emit(action, props.comment)
}
</script>

<style scoped>
.comment {
  display: grid;
  grid-template-columns: auto minmax(0, 1fr);
  align-items: start;
  gap: 0.65rem;
  padding: 0.85rem clamp(0.55rem, 2vw, 0.9rem);
}
.comment.accepted {
  background: #f1f8f5;
  border-radius: 0.7rem;
}
.comment-head {
  display: flex;
  align-items: flex-start;
  justify-content: space-between;
  gap: 0.35rem;
}
.byline {
  display: flex;
  align-items: center;
  flex-wrap: wrap;
  column-gap: 0.52rem;
  row-gap: 0.2rem;
  min-width: 0;
  min-height: 1.7rem;
}
.byline strong {
  color: var(--color-heading);
  overflow-wrap: anywhere;
  font-size: 0.9rem;
}
.byline time,
.byline > span,
.removed {
  color: #536984;
  font-size: 0.76rem;
}
.comment-body {
  white-space: pre-wrap;
  overflow-wrap: anywhere;
  margin: 0.3rem 0 0.4rem;
  line-height: 1.62;
}
.byline .badge {
  color: #206955;
  font-weight: 700;
}
.badge,
.comment-actions button,
.option-list button {
  display: inline-flex;
  align-items: center;
  gap: 0.28rem;
}
.badge svg,
.comment-actions svg,
.option-list svg {
  flex: none;
  width: 0.9rem;
  height: 0.9rem;
}
.avatar {
  display: grid;
  place-items: center;
  width: 1.9rem;
  height: 1.9rem;
  border-radius: 50%;
  background: #eaf2fb;
  color: #315783;
}
.avatar svg {
  width: 0.95rem;
  height: 0.95rem;
}
.removed {
  grid-column: 1 / -1;
  margin: 0;
}
.comment-actions {
  display: flex;
  align-items: center;
  flex-wrap: wrap;
  gap: 0.1rem 0.45rem;
  margin-inline-start: -0.28rem;
}
.comment-actions button,
.comment-more summary,
.option-list button {
  border: 0;
  background: transparent;
  color: #48607e;
  border-radius: 0.45rem;
}
.comment-actions button {
  min-height: 1.95rem;
  padding: 0.25rem 0.28rem;
  font-size: 0.79rem;
  white-space: nowrap;
}
.comment-actions button:hover,
.comment-more summary:hover,
.option-list button:hover {
  background: #edf3fa;
  color: var(--color-primary);
}
.comment-actions button[aria-pressed='true'] {
  color: #933e54;
  font-weight: 700;
}
.comment-actions button[aria-pressed='true'] svg {
  fill: #f5dbe4;
}
.comment-actions .accept {
  color: #206955;
  font-weight: 650;
}
.comment-more {
  position: relative;
  flex: none;
}
.comment-more[open] {
  z-index: 2;
}
.comment-more summary {
  display: grid;
  place-items: center;
  width: 2rem;
  height: 1.8rem;
  cursor: pointer;
  list-style: none;
}
.comment-more summary::-webkit-details-marker {
  display: none;
}
.comment-more summary svg {
  width: 1.12rem;
  height: 1.12rem;
  stroke-width: 2.6;
}
.option-list {
  position: absolute;
  inset-inline-end: 0;
  inset-block-start: calc(100% + 0.25rem);
  width: max-content;
  min-width: 8rem;
  display: grid;
  gap: 0.16rem;
  padding: 0.3rem;
  background: white;
  border: 1px solid var(--color-border);
  border-radius: 0.65rem;
  box-shadow: 0 6px 18px #17325b24;
}
.option-list button {
  min-height: 2.15rem;
  justify-content: flex-start;
  padding: 0.35rem 0.55rem;
  text-align: start;
  font-size: 0.83rem;
}
.option-list .remove {
  color: #9a3549;
}
.option-list .remove:hover {
  color: #852c40;
  background: #fbecf1;
}
.comment-actions button:disabled,
.option-list button:disabled {
  opacity: 0.5;
}
.inline-editor:not(:empty) {
  margin-top: 0.6rem;
}
@media (max-width: 390px) {
  .comment {
    gap: 0.45rem;
  }
  .avatar {
    width: 1.62rem;
    height: 1.62rem;
  }
  .comment-actions {
    gap: 0.06rem 0.22rem;
  }
}
</style>
