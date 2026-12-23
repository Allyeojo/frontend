<template>
  <div class="categories" role="group" aria-label="여행 유형">
    <button
      v-for="type in types || trip.categories"
      :key="type"
      :aria-pressed="model === type"
      @click="model = type"
    >
      <TravelIcon :name="type" /> {{ type }}
      <small v-if="type === model && count != null">{{ count.toLocaleString('ko-KR') }}</small>
    </button>
  </div>
</template>
<script setup>
import TravelIcon from './TravelIcon.vue'
import { useTrip } from '@/stores/trip'
const trip = useTrip()
defineProps({ count: Number, types: { type: Array, default: null } })
const model = defineModel({ type: String, required: true })
</script>
<style scoped>
.categories {
  display: flex;
  flex-wrap: wrap;
  gap: 8px;
}
.categories button {
  display: inline-flex;
  align-items: center;
  gap: 7px;
  padding: 8px 13px;
  background: var(--color-background);
  border: 1px solid var(--color-border);
  color: #565767;
  border-radius: 9999px;
  font-weight: 600;
  font-size: 0.87rem;
}
.categories button:hover {
  background: var(--color-background-soft);
}
.categories button[aria-pressed='true'] {
  color: var(--color-on-brand);
  background: var(--color-primary);
  border-color: var(--color-primary);
}
.categories small {
  font-size: 0.72rem;
  font-variant-numeric: tabular-nums;
}
</style>
