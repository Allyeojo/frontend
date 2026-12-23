<template>
  <button type="button" class="button" :class="variant"><slot /></button>
</template>

<script setup>
defineProps({
  variant: {
    type: String,
    default: 'primary',
    validator: (value) => ['primary', 'secondary'].includes(value),
  },
})
</script>

<style scoped>
.button {
  border: 0;
  border-radius: var(--radius-control);
  padding: 0.4rem var(--space-4);
  min-height: var(--control-min-size);
  background: var(--color-primary);
  color: var(--color-on-brand);
  font: inherit;
  font-weight: 600;
  cursor: pointer;
}

.secondary {
  border: 1px solid #d1d5db;
  background: white;
  color: var(--color-primary);
}

.button:focus-visible {
  outline-color: var(--color-text);
}

.button:disabled {
  opacity: 0.55;
  cursor: default;
}
</style>
