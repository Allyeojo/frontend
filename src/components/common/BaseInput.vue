<template>
  <div class="field">
    <label :for="inputId">{{ label }}</label>
    <input :id="inputId" v-bind="$attrs" v-model="value" />
  </div>
</template>

<script setup>
import { computed, useId } from 'vue'

defineOptions({ inheritAttrs: false })
const props = defineProps({
  label: { type: String, required: true },
  id: String,
})
const generatedId = useId()
const inputId = computed(() => props.id ?? generatedId)
const value = defineModel()
</script>

<style scoped>
.field {
  display: grid;
  gap: 0.375rem;
}
input {
  width: 100%;
  min-height: var(--control-min-size);
  padding: 0.5rem var(--space-3);
  border: 1px solid var(--color-border-hover);
  border-radius: var(--radius-control);
  background: var(--color-background);
  color: var(--color-text);
  font: inherit;
  font-size: max(1rem, 16px);
}
</style>
