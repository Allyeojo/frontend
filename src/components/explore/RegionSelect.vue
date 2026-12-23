<script setup>
import { useTrip } from '@/stores/trip'
const region = defineModel({ type: String })
const trip = useTrip()
</script>
<template>
  <select v-model="region" aria-label="여행 지역" required>
    <option value="" disabled>여행 지역 선택</option>
    <option v-for="r in trip.regions" :key="r.id" :value="r.id">
      {{ r.city === '전체' ? r.province : r.province + ' · ' + r.label }}
    </option>
  </select>
</template>
