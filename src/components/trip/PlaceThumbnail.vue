<template>
  <div
    class="thumb"
    :class="{ 'category-fallback': fallback === 'category' }"
    :data-category="place.category"
    aria-hidden="true"
  >
    <template v-if="fallback === 'category'">
      <div v-if="!image || failed" class="category-identity">
        <span class="place-monogram">{{ monogram }}</span>
        <span class="category-chip">{{ place.category || '여행지' }}</span>
      </div>
    </template>
    <TravelIcon v-else :name="place.category" />
    <img
      v-if="image && !failed"
      :src="image"
      alt=""
      loading="lazy"
      draggable="false"
      @error="failed = true"
    />
  </div>
</template>
<script setup>
import { computed, ref, watch } from 'vue'
import TravelIcon from '../explore/TravelIcon.vue'
const props = defineProps({
  place: { type: Object, required: true },
  fallback: { type: String, default: 'icon' },
})
const monogram = computed(() =>
  Array.from((props.place.name || '여행지').trim() || '여행지')
    .slice(0, 2)
    .join(''),
)
const failed = ref(false)
const image = computed(() => {
  const src = props.place.image || ''
  if (/^https:\/\//i.test(src)) return src
  if (/^http:\/\/tong\.visitkorea\.or\.kr\//i.test(src)) return src.replace(/^http:/i, 'https:')
  return ''
})
watch(image, () => (failed.value = false))
</script>
<style scoped>
.thumb {
  position: relative;
  isolation: isolate;
  pointer-events: none;
  user-select: none;
  overflow: hidden;
  display: grid;
  place-items: center;
  color: var(--color-primary);
  background: var(--color-secondary);
}
.thumb svg {
  width: 30%;
  height: 42%;
  max-width: 52px;
  opacity: 0.85;
}
.thumb img {
  position: absolute;
  inset: 0;
  width: 100%;
  height: 100%;
  object-fit: cover;
}
/* A category identity is used only on result cards. Existing thumbnail views retain their icons. */
.thumb.category-fallback {
  --thumb-light: #e4eefb;
  --thumb-dark: #c7d9f0;
  --thumb-ink: #2d537c;
  background: linear-gradient(145deg, var(--thumb-light), var(--thumb-dark));
  color: var(--thumb-ink);
}
.category-fallback[data-category='음식점'] {
  --thumb-light: #f9ead9;
  --thumb-dark: #ebcbb0;
  --thumb-ink: #8c542f;
}
.category-fallback[data-category='숙박'] {
  --thumb-light: #eae4f8;
  --thumb-dark: #d5c8ed;
  --thumb-ink: #66518b;
}
.category-fallback[data-category='문화시설'],
.category-fallback[data-category='공연'],
.category-fallback[data-category='행사/공연/축제'] {
  --thumb-light: #f7e4e9;
  --thumb-dark: #ecc7d2;
  --thumb-ink: #914a66;
}
.category-fallback[data-category='쇼핑'] {
  --thumb-light: #e1efee;
  --thumb-dark: #bfe0dc;
  --thumb-ink: #356b64;
}
.category-fallback[data-category='레포츠'],
.category-fallback[data-category='관광지'],
.category-fallback[data-category='여행코스'] {
  --thumb-light: #e4f0e8;
  --thumb-dark: #c8e1d1;
  --thumb-ink: #386b50;
}
.category-identity {
  display: grid;
  justify-items: center;
  gap: 3px;
  padding: 4px;
  width: 100%;
  min-width: 0;
}
.place-monogram {
  font-size: 1.03rem;
  line-height: 1.3;
  font-weight: 800;
  letter-spacing: -0.07em;
}
.category-chip {
  max-width: 100%;
  padding: 2px 5px;
  border-radius: 4px;
  background: rgb(255 255 255 / 60%);
  font-size: 0.63rem;
  font-weight: 700;
  line-height: 1.35;
  text-align: center;
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
}
</style>
