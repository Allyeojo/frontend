<template>
  <nav v-if="totalCount > 0" class="pagination" aria-label="페이지 이동">
    <BaseButton
      v-if="jump && pages > 1"
      variant="secondary"
      :disabled="page === 1 || disabled"
      aria-label="첫 페이지"
      @click="$emit('change', 1)"
      >처음</BaseButton
    >
    <BaseButton
      variant="secondary"
      :disabled="page <= 1 || disabled"
      @click="$emit('change', page - 1)"
      >이전</BaseButton
    >
    <form v-if="jump" @submit.prevent="go">
      <input
        v-model.number="target"
        type="number"
        aria-label="이동할 페이지"
        min="1"
        :max="pages"
        required
        :disabled="disabled"
      />
      <span>/ {{ pages.toLocaleString('ko-KR') }}</span
      ><button :disabled="disabled">이동</button>
    </form>
    <span v-else aria-live="polite">{{ page }} / {{ pages }}</span>
    <BaseButton
      variant="secondary"
      :disabled="page * size >= totalCount || disabled"
      @click="$emit('change', page + 1)"
      >다음</BaseButton
    >
    <BaseButton
      v-if="jump && pages > 1"
      variant="secondary"
      :disabled="page >= pages || disabled"
      aria-label="마지막 페이지"
      @click="$emit('change', pages)"
      >끝</BaseButton
    >
  </nav>
</template>
<script setup>
import BaseButton from './BaseButton.vue'
import { computed, ref, watch } from 'vue'
const props = defineProps({
  jump: Boolean,
  page: Number,
  size: Number,
  totalCount: Number,
  disabled: Boolean,
})
const emit = defineEmits(['change'])
const pages = computed(() => Math.max(1, Math.ceil(props.totalCount / props.size)))
const target = ref(props.page)
watch(
  () => props.page,
  (n) => (target.value = n),
)
function go() {
  if (Number.isInteger(target.value) && target.value >= 1 && target.value <= pages.value)
    emit('change', target.value)
}
</script>

<style scoped>
.pagination form {
  display: flex;
  align-items: center;
  gap: 6px;
}
.pagination input {
  width: 4.1rem;
  text-align: center;
  padding: 6px 2px;
  font-weight: 700;
  color: var(--color-primary);
  border: 1px solid var(--color-border);
  border-radius: var(--radius-control);
}
.pagination form button {
  border: 0;
  background: transparent;
  color: var(--color-primary);
}
.pagination {
  gap: 0.45rem;
  flex-wrap: wrap;
}
</style>
