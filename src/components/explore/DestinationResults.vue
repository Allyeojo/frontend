<template>
  <RequestState
    :loading="status === 'loading' || status === 'idle'"
    loading-text="여행지를 불러오는 중입니다."
    :error="status === 'error' ? error || '여행지를 불러오지 못했습니다.' : ''"
    :empty="status === 'ready' && !count"
    empty-title="선택한 조건에 맞는 여행지가 없습니다."
    @retry="$emit('retry')"
  />
  <slot v-if="status === 'ready' && count" />
</template>
<script setup>
import RequestState from '../common/RequestState.vue'
defineProps({ status: String, count: Number, error: String })
defineEmits(['retry'])
</script>
