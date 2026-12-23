<script setup>
import PlaceThumbnail from '@/components/trip/PlaceThumbnail.vue'
import { meters } from '@/stores/exploreTray'

defineProps({
  place: { type: Object, required: true },
  category: String,
  locality: String,
  target: Object,
  canAdd: Boolean,
  busy: Boolean,
})
defineEmits(['pick'])
</script>

<template>
  <article class="candidate">
    <PlaceThumbnail :place="place" />
    <div class="candidate-copy">
      <small>{{ category }}</small>
      <h3 :title="place.name">{{ place.name }}</h3>
      <p :title="place.address || place.reason">{{ place.address || place.reason || locality }}</p>
      <small v-if="target"
        >선택 장소에서 약 {{ (meters(place, target) / 1000).toFixed(1) }}km</small
      >
    </div>
    <button type="button" :disabled="busy || (!target && !canAdd)" @click="$emit('pick')">
      {{ target ? '이곳으로 교체' : '+ 코스에 추가' }}
    </button>
  </article>
</template>

<style scoped>
.candidate {
  display: grid;
  grid-template-columns: 4rem minmax(0, 1fr) auto;
  gap: 0.65rem;
  align-items: center;
  padding: 0.65rem 0.25rem;
  border-top: 1px dashed var(--color-border);
}
.thumb {
  width: 100%;
  aspect-ratio: 1;
  border-radius: var(--radius-control);
  border: 2px solid var(--color-background);
  box-shadow: 0 0 0 1px var(--color-border);
}
.candidate-copy {
  min-width: 0;
  line-height: 1.45;
}
h3,
p {
  overflow: hidden;
  white-space: nowrap;
  text-overflow: ellipsis;
}
h3 {
  font-size: 1rem;
  font-weight: 750;
}
small {
  font-size: 0.75rem;
  color: var(--stamp-green);
  font-weight: 650;
}
p {
  font-size: 0.8rem;
  color: var(--ink-muted);
}

button {
  padding: 0.38rem 0.6rem;
  background: var(--sky);
  border: 1px solid var(--color-border);
  border-radius: 10px;
  color: var(--color-primary);
  font-weight: 700;
  font-size: 0.8rem;
  cursor: pointer;
}

button:enabled:hover {
  background: var(--color-primary);
  color: var(--color-on-brand);
}
button:disabled {
  opacity: 0.55;
  cursor: default;
}
@container (max-width:350px) {
  .candidate {
    grid-template-columns: 3rem minmax(0, 1fr) auto;
    gap: 0.45rem;
  }
  button {
    font-size: 0.74rem;
    padding: 0.45rem 0.3rem;
  }
}
</style>
