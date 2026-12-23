<template>
  <button
    class="destination"
    :class="{ compact, selected }"
    :aria-pressed="compact ? selected : undefined"
    @click="$emit('select', place)"
  >
    <span class="thumbnail"
      ><img
        v-if="place.image && !imageError"
        :src="place.image"
        loading="lazy"
        alt=""
        @error="imageError = true"
      /><span v-else class="placeholder" :data-category="destinationType(place)"
        ><TravelIcon :name="destinationType(place)" /> {{ place.category }}</span
      ></span
    >
    <span
      ><strong>{{ place.name }}</strong
      ><small
        >{{ compact ? destinationType(place) : region.province }} ·
        {{ place.address || region.city || region.province }}</small
      ><span class="detail">{{ compact ? '지도에서 보기' : '자세히 보기' }} ↗</span></span
    >
  </button>
</template>
<script setup>
import TravelIcon from './TravelIcon.vue'
import { destinationType } from '@/data/regions'
import { computed, ref, watch } from 'vue'
import { useTrip } from '@/stores/trip'
const trip = useTrip()
const props = defineProps({
  place: { type: Object, required: true },
  compact: Boolean,
  selected: Boolean,
  regionOverride: Object,
})
defineEmits(['select'])
const region = computed(() => props.regionOverride || trip.regionById(props.place.region))
const imageError = ref(false)
watch(
  () => props.place.image,
  () => {
    imageError.value = false
  },
)
</script>
<style scoped>
.destination {
  display: block;
  text-align: left;
  border: 1px solid transparent;
  padding: 0.6rem;
  border-radius: 14px;
  width: 100%;
}
.destination:is(:focus-visible, .selected) {
  background: var(--color-background-soft);
}
.thumbnail {
  display: block;
  overflow: hidden;
  border-radius: 12px;
}
.destination img,
.placeholder {
  width: 100%;
  aspect-ratio: 2/1;
  object-fit: cover;
  border-radius: 12px;
  display: block;
}
.placeholder {
  display: grid;
  place-items: center;
  background: var(--color-secondary);
  color: var(--color-primary);
}
.destination strong {
  display: block;
  font-size: 1.15rem;
  font-weight: 720;
  margin: 0.55rem 0 0.2rem;
}
.detail {
  font-size: 0.76rem;
  display: block;
  color: var(--color-primary);
}
.compact {
  display: grid;
  grid-template-columns: 30% 1fr;
  gap: 1rem;
  align-items: center;
}
.compact img,
.compact .placeholder {
  aspect-ratio: 1.45;
}
.compact strong {
  margin: 0;
}

.destination.selected {
  border-color: color-mix(in srgb, var(--color-primary) 42%, transparent);
  background: var(--color-secondary);
}
@media (hover: hover) and (pointer: fine) {
  .destination:hover {
    background: var(--color-background-soft);
  }
}
@media (prefers-reduced-motion: no-preference) {
  .destination {
    transition:
      transform 150ms ease-out,
      background-color 150ms,
      border-color 150ms,
      box-shadow 150ms;
  }
  .thumbnail img {
    transition: transform 260ms ease-out;
  }
  .destination:active {
    transform: scale(0.985);
  }
}
@media (hover: hover) and (pointer: fine) and (prefers-reduced-motion: no-preference) {
  .destination:hover:not(:active) {
    transform: translateY(-2px);
    box-shadow: 0 5px 16px #25185c10;
  }
  .destination:hover .thumbnail img {
    transform: scale(1.045);
  }
}
.compact {
  grid-template-columns: clamp(72px, 22%, 106px) 1fr;
  gap: 15px;
  padding: 0;
  border: 0;
  border-radius: 0;
  background: transparent;
}
.compact:is(.selected, :hover, :focus-visible) {
  background: transparent;
  transform: none;
  box-shadow: none;
}
.compact strong {
  font-size: 1.08rem;
  line-height: 1.4;
}
.compact small {
  display: block;
  margin: 4px 0 8px;
  color: #686a79;
  font-size: 0.8rem;
}
.compact .thumbnail :is(img, .placeholder) {
  aspect-ratio: 1.2;
  border-radius: 9px;
}
.placeholder {
  --tint: #ded7f4;
  --ink: #675287;
  align-content: center;
  justify-items: center;
  gap: 5px;
  background:
    repeating-radial-gradient(
      ellipse at 110% 135%,
      transparent 0 14px,
      #ffffff55 15px 16px,
      transparent 17px 23px
    ),
    linear-gradient(130deg, #fff8ef, var(--tint) 80%);
  color: var(--ink);
  font-size: 0.75rem;
  font-weight: 650;
}
.placeholder[data-category='음식점'] {
  --tint: #f7d1bb;
  --ink: #864e34;
}
.placeholder[data-category='관광지'] {
  --tint: #c7e6d9;
  --ink: #376455;
}
.placeholder[data-category='숙박'] {
  --tint: #cedff6;
  --ink: #465f84;
}
.placeholder[data-category='쇼핑'] {
  --tint: #efd1df;
  --ink: #80556d;
}
.placeholder[data-category='여행코스'] {
  --tint: #d4e8b9;
  --ink: #50653c;
}
.placeholder[data-category^='공연'] {
  --tint: #f7dcad;
  --ink: #785631;
}
.placeholder svg {
  box-sizing: content-box;
  width: clamp(1.65rem, 3vw, 2.6rem);
  height: auto;
  padding: 0.55em;
  background: #ffffff94;
  border: 1px solid #ffffffcf;
  border-radius: 50%;
  stroke-width: 1.35;
}
.compact .placeholder {
  gap: 1px;
}
.compact .placeholder svg {
  width: 1.3rem;
  padding: 0.35em;
}
</style>
