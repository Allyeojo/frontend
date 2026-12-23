<template>
  <div class="alert" :class="variant" :role="variant === 'error' ? 'alert' : 'status'">
    <slot />
  </div>
</template>

<script setup>
defineProps({
  variant: {
    type: String,
    default: 'info',
    validator: (value) => ['info', 'error'].includes(value),
  },
})
</script>

<style scoped>
.alert {
  padding: var(--space-3) var(--space-4);
  border-radius: var(--radius-control);
  background: var(--color-secondary);
  color: var(--color-primary);
}
.error {
  background: #ffe5df;
  color: #781e12;
}
</style>
