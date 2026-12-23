<script setup>
import { computed } from 'vue'
import { eventPeriodStatus } from './eventPeriod'

const props = defineProps({ details: Object, trip: Object, day: String })
const status = computed(() => eventPeriodStatus(props.details, props.trip, props.day))
</script>

<template>
  <span class="event-period" :class="status.state">
    <span v-if="status.period" class="period">{{ status.period }}</span>
    <span v-if="status.label" class="notice">
      <span v-if="status.state === 'warning'" aria-hidden="true">⚠</span>
      {{ status.label }}
    </span>
  </span>
</template>

<style scoped>
.event-period {
  display: grid;
  gap: 3px;
  font-size: 0.75rem;
  color: var(--ink-muted);
  line-height: 1.4;
  white-space: normal;
}
.period {
  font-weight: 650;
}
.warning .notice {
  display: inline-block;
  justify-self: start;
  padding: 3px 6px;
  border-radius: 6px;
  color: #92400e;
  background: #fff1d6;
  font-weight: 700;
}
</style>
