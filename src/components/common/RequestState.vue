<template>
  <div v-if="loading" class="state-box" role="status" aria-live="polite">
    <LoadingSpinner /> {{ loadingText }}
  </div>
  <div v-else-if="error" class="state-box error-state" role="alert">
    <img :src="mascot" width="128" alt="" />
    <h2>불러오지 못했어요</h2>
    <p>{{ error }}</p>
    <div class="state-actions">
      <RouterLink class="primary-link" to="/">홈으로 돌아가기</RouterLink
      ><BaseButton v-if="retry" variant="secondary" @click="$emit('retry')"
        >다시 불러오기</BaseButton
      >
    </div>
    <slot name="error" />
  </div>
  <div v-else-if="empty" class="state-box">
    <h2>{{ emptyTitle }}</h2>
    <p>{{ emptyText }}</p>
    <slot />
  </div>
</template>
<script setup>
import mascot from '@/assets/haru-swallow.png?inline'
import BaseButton from './BaseButton.vue'
import LoadingSpinner from './LoadingSpinner.vue'
defineProps({
  loading: Boolean,
  error: { type: String, default: '' },
  empty: Boolean,
  retry: { type: Boolean, default: true },
  loadingText: { type: String, default: '불러오는 중입니다…' },
  emptyTitle: { type: String, default: '아직 내용이 없어요' },
  emptyText: { type: String, default: '' },
})
defineEmits(['retry'])
</script>
