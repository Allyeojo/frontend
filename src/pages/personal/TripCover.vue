<script setup>
import { ref } from 'vue'
const props = defineProps({ place: Object })
const failed = ref(false)
</script>
<template>
  <div class="cover" aria-hidden="true">
    <img
      v-if="props.place?.image && !failed"
      :src="place.image"
      alt=""
      loading="lazy"
      @error="failed = true"
    />
    <svg v-else viewBox="0 0 480 200" preserveAspectRatio="xMidYMid slice">
      <path fill="var(--sky)" d="M0 0H480V200H0Z" />
      <circle cx="338" cy="76" r="32" fill="var(--stamp-gold)" />
      <path fill="var(--color-border)" d="M0 116Q75 64 149 113T284 114T480 98V200H0Z" />
      <path fill="var(--color-border-hover)" d="M0 153Q100 45 213 135T480 111V200H0Z" />
      <path fill="var(--color-primary)" d="M0 145Q108 193 250 151T480 137V200H0Z" />
      <path
        d="M0 62Q112 15 166 66T271 63"
        stroke="var(--ink-muted)"
        stroke-dasharray="5 6"
        fill="none"
      />
      <path fill="var(--color-primary)" d="M270 58L300 42 283 72 280 59 293 48 277 57Z" />
    </svg>
  </div>
</template>
<style scoped>
.cover {
  position: relative;
  overflow: hidden;
  background: var(--sky);
}
.cover > * {
  position: absolute;
  inset: 0;
  width: 100%;
  height: 100%;
  object-fit: cover;
}
</style>
