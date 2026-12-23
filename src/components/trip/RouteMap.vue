<template>
  <GooglePlaceMap
    :places="stops"
    :preview="preview"
    :selected="selected"
    :day-by-id="dayById"
    :day-colors="dayColors"
    @select="$emit('select', $event)"
    route-line
  >
    <div
      class="map"
      role="group"
      :aria-label="region + ' 일대 경로 개략도. ' + stops.map((p) => p.name).join(', ')"
    >
      <svg
        viewBox="0 0 800 420"
        preserveAspectRatio="xMidYMid slice"
        role="group"
        aria-label="방문 경로"
      >
        <defs>
          <pattern
            id="blocks"
            width="83"
            height="58"
            patternUnits="userSpaceOnUse"
            patternTransform="rotate(-24)"
          >
            <rect width="83" height="58" fill="#faf7ec" />
            <rect x="3" y="3" width="75" height="51" rx="4" fill="#e4e0ce" />
            <path d="M30 3v51m27-51v51M3 29h75" stroke="#f5f0df" stroke-width="3" />
          </pattern>
        </defs>
        <rect width="800" height="420" fill="url(#blocks)" />
        <path
          d="M-50 175 Q85 135 142 226 T313 329 L264 450H0Z"
          fill="#c5d6aa"
          stroke="#f6f1de"
          stroke-width="7"
        />
        <path
          d="M-40 335Q115 268 234 360T520 450"
          stroke="#f5f2df"
          stroke-width="100"
          fill="none"
        />
        <path d="M-40 335Q115 268 234 360T520 450" stroke="#afcfd0" stroke-width="87" fill="none" />
        <g fill="none" stroke="#fffbea" stroke-width="13">
          <path d="M-30 111Q259 190 840 11M226 -20L473 450M-20 273L820 63M530 -30L744 445" />
        </g>
        <g v-for="(path, day) in dayPaths" :key="day">
          <polyline
            :points="path.join(' ')"
            fill="none"
            stroke="#fff"
            stroke-width="9"
            stroke-linejoin="round"
          />
          <polyline
            :points="path.join(' ')"
            fill="none"
            stroke="var(--color-primary)"
            stroke-width="4"
            stroke-dasharray="7 5"
            stroke-linecap="round"
            stroke-linejoin="round"
          />
        </g>
        <g
          v-for="(place, i) in points"
          role="button"
          tabindex="0"
          :aria-label="place.name"
          @click="$emit('select', place)"
          @keydown.enter="$emit('select', place)"
          @keydown.space.prevent="$emit('select', place)"
          :key="place.id"
          :transform="'translate(' + place.x * 8 + ' ' + place.y * 4.2 + ')'"
        >
          <circle
            :r="place.id === selected ? 21 : 17"
            :fill="place.id === selected ? 'var(--stamp-green)' : 'var(--color-primary)'"
            stroke="#fff"
            stroke-width="4"
          />
          <text text-anchor="middle" y="5" fill="white" font-size="14" font-weight="700">
            {{ i + 1 }}
          </text>
          <rect
            :x="-place.name.length * 7 - 9"
            y="23"
            :width="place.name.length * 14 + 18"
            height="25"
            rx="7"
            fill="#fffdf6"
          />
          <text y="40" text-anchor="middle" fill="#274333" font-size="14">{{ place.name }}</text>
        </g>
        <g
          v-if="previewPoint"
          :transform="'translate(' + previewPoint.x * 8 + ' ' + previewPoint.y * 4.2 + ')'"
        >
          <circle r="17" fill="#e8e2ff" stroke="#513bb9" stroke-width="3" stroke-dasharray="3 2" />
          <text y="-24" text-anchor="middle">{{ previewPoint.name }}</text>
        </g></svg
      ><span class="map-tag">{{ region }} · 경로 개략도</span>
    </div>
  </GooglePlaceMap>
</template>
<script setup>
import { computed } from 'vue'
import { positionPlaces } from '@/services/attractionAdapter'
import GooglePlaceMap from '@/components/maps/GooglePlaceMap.vue'
defineEmits(['select'])
const props = defineProps({
  preview: Object,
  selected: String,
  region: { type: String, required: true },
  stops: { type: Array, required: true },
  dayById: { type: Object, default: () => ({}) },
  dayColors: { type: Array, default: () => [] },
})
const plotted = computed(() =>
  positionPlaces([
    ...props.stops,
    ...(props.preview && !props.stops.some((p) => p.id === props.preview.id)
      ? [props.preview]
      : []),
  ]),
)
const points = computed(() => plotted.value.slice(0, props.stops.length))
const dayPaths = computed(() => {
  const paths = Object.create(null)
  for (const point of points.value) {
    const day = props.dayById[point.id] || 'default'
    paths[day] ??= []
    paths[day].push(point.x * 8 + ',' + point.y * 4.2)
  }
  return paths
})
const previewPoint = computed(() => plotted.value[props.stops.length])
</script>
<style scoped>
.map {
  position: relative;
  overflow: hidden;
  background: #e4e0ce;
  border-radius: 14px;
}
.map svg {
  width: 100%;
  height: auto;
  display: block;
}
.map-tag {
  position: absolute;
  top: 12px;
  left: 12px;
  background: #fffcf2ed;
  border-radius: 6px;
  padding: 4px 10px;
  color: #47503d;
  font-size: 0.75rem;
  font-weight: 650;
}
</style>
