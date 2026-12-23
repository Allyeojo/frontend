<template>
  <span role="status" :aria-label="label" class="spinner"></span>
</template>

<script setup>
defineProps({ label: { type: String, default: '로딩 중' } })
</script>

<style scoped>
.spinner {
  display: inline-block;
  width: 1.5em;
  height: 1.5em;
  vertical-align: middle;
  border: 0.2em solid var(--color-border-hover);
  border-top-color: var(--color-primary);
  border-radius: 50%;
  animation: spin 0.8s linear infinite;
}
@keyframes spin {
  to {
    transform: rotate(1turn);
  }
}
@media (prefers-reduced-motion: reduce) {
  .spinner {
    animation: none;
  }
}
</style>
