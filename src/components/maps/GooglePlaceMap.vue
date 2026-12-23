<template>
  <template v-if="mapsKey && !failed && !mapsAuthFailed">
    <div
      ref="canvas"
      class="google-map"
      :aria-label="routeLine ? '일정 방문 순서 지도' : '여행지 지도'"
    ></div>
    <small v-if="routeLine">번호와 연결선은 방문 순서를 표시합니다.</small>
  </template>
  <template v-else>
    <iframe
      v-if="embedUrl"
      class="google-map embedded"
      :src="embedUrl"
      :title="focusPlace.name + ' Google 지도'"
      loading="lazy"
      referrerpolicy="strict-origin-when-cross-origin"
      allowfullscreen
    ></iframe>
    <small v-if="routeLine && focusPlace"
      >{{ preview ? '장소 미리보기' : '선택 위치' }} · {{ focusPlace.name }}</small
    >
    <details v-if="routeLine || !embedUrl">
      <summary>방문 위치 개략도 보기</summary>
      <slot />
    </details>
  </template>
</template>
<script setup>
import { computed, ref, onMounted, onBeforeUnmount, watch } from 'vue'
import { loadGoogleMaps, mapsKey, mapsAuthFailed } from '@/services/googleMaps'
const props = defineProps({
  places: { type: Array, required: true },
  selected: String,
  preview: Object,
  routeLine: Boolean,
  dayById: { type: Object, default: () => ({}) },
  dayColors: { type: Array, default: () => [] },
})
const emit = defineEmits(['select'])
const canvas = ref(null),
  failed = ref(false)
const focusPlace = computed(
  () =>
    props.preview ?? props.places.find((place) => place.id === props.selected) ?? props.places[0],
)
const embedUrl = computed(() => {
  const place = focusPlace.value
  if (!Number.isFinite(place?.lat) || !Number.isFinite(place?.lng)) return ''
  const url = new URL('https://maps.google.com/maps')
  url.search = new URLSearchParams({
    q: place.lat + ',' + place.lng,
    z: '15',
    hl: 'ko',
    output: 'embed',
  })
  return url.href
})
let maps, map
let returnCenter
let previewPin
function showPreview() {
  if (previewPin) {
    previewPin.map = null
    previewPin = null
  }
  const p = props.preview
  if (!map) return
  if (!Number.isFinite(p?.lat) || !Number.isFinite(p?.lng)) {
    if (returnCenter && !props.selected) map.panTo(returnCenter)
    returnCenter = null
    return
  }
  const position = { lat: p.lat, lng: p.lng }
  const existing = pins.some((pin) => pin.id === p.id)
  if (!existing) {
    previewPin = new maps.marker.AdvancedMarkerElement({ map, position, title: p.name, zIndex: 5 })
    const label = document.createElement('span')
    label.className = 'preview-marker'
    label.textContent = p.name
    previewPin.append(label)
  }
  if (!map.getBounds()?.contains(position)) {
    returnCenter ??= map.getCenter()
    map.panTo(position)
  }
}
watch(() => props.preview, showPreview)
let pins = []
function clear() {
  for (const { overlay, label, listener } of pins) {
    label.removeEventListener('click', listener)
    overlay.setMap(null)
  }
  pins = []
  for (const line of lines) line.setMap(null)
  lines = []
}
function highlight() {
  for (const { label, id } of pins) {
    const selected = id === props.selected
    label.classList.toggle('chosen', selected)
  }
}
let lines = []
function createRouteOverlay(place, index, color) {
  const element = document.createElement('button')
  element.type = 'button'
  element.className = 'haru-map-pin'
  element.textContent = String(index + 1)
  element.setAttribute('aria-label', place.name)
  element.style.setProperty('--pin-color', color)
  const Overlay = class extends maps.OverlayView {
    constructor() {
      super()
      this.position = new maps.LatLng(place.lat, place.lng)
      this.div = null
    }
    onAdd() {
      this.div = element
      this.getPanes().overlayMouseTarget.append(this.div)
    }
    draw() {
      const point = this.getProjection()?.fromLatLngToDivPixel(this.position)
      if (!point || !this.div) return
      this.div.style.left = point.x + 'px'
      this.div.style.top = point.y + 'px'
    }
    onRemove() {
      this.div?.remove()
      this.div = null
    }
  }
  const overlay = new Overlay()
  overlay.setMap(map)
  const listener = () => emit('select', place)
  element.addEventListener('click', listener)
  return { id: place.id, label: element, overlay, listener, position: overlay.position }
}
function draw() {
  if (!map) return
  clear()
  const bounds = new maps.LatLngBounds()
  const pathByDay = new Map()
  const dayOrder = [
    ...new Set(props.places.map((place) => props.dayById[place.id]).filter(Boolean)),
  ]
  props.places.forEach((place, i) => {
    const { lat, lng } = place
    if (!Number.isFinite(lat) || !Number.isFinite(lng)) return
    const position = { lat, lng }
    bounds.extend(position)
    const day = props.dayById[place.id] || ''
    if (!pathByDay.has(day)) pathByDay.set(day, [])
    pathByDay.get(day).push(position)
    const dayIndex = dayOrder.indexOf(day)
    const color = props.dayColors[dayIndex < 0 ? 0 : dayIndex % props.dayColors.length] || '#4F46E5'
    pins.push(createRouteOverlay(place, i, color))
  })
  if (props.routeLine)
    for (const [day, path] of pathByDay) {
      if (path.length < 2) continue
      const dayIndex = dayOrder.indexOf(day)
      const color =
        props.dayColors[dayIndex < 0 ? 0 : dayIndex % props.dayColors.length] || '#4F46E5'
      lines.push(
        new maps.Polyline({
          map,
          path,
          strokeColor: color,
          strokeOpacity: 0,
          strokeWeight: 3,
          icons: [
            {
              icon: { path: 'M 0,-1 0,1', strokeColor: color, strokeOpacity: 1, strokeWeight: 3 },
              offset: '0',
              repeat: '13px',
            },
          ],
        }),
      )
    }
  const path = [...pathByDay.values()].flat()
  if (path.length === 1) {
    map.setCenter(path[0])
    map.setZoom(15)
  } else if (path.length) map.fitBounds(bounds, 48)
  highlight()
  showPreview()
}
watch(() => props.places, draw)
watch(() => props.dayById, draw, { deep: true })
watch(
  () => props.selected,
  () => {
    highlight()
    const picked = pins.find((pin) => pin.id === props.selected)
    if (picked) map.panTo(picked.position)
  },
)
onMounted(async () => {
  if (!mapsKey || mapsAuthFailed.value) return
  try {
    maps = await loadGoogleMaps()
    if (!canvas.value || mapsAuthFailed.value) return
    map = new maps.Map(canvas.value, {
      mapId: import.meta.env.VITE_GOOGLE_MAPS_MAP_ID?.trim() || 'DEMO_MAP_ID',
      center: { lat: 35.83, lng: 129.22 },
      zoom: 12,
      streetViewControl: false,
      mapTypeControl: false,
    })
    draw()
  } catch {
    failed.value = true
  }
})
onBeforeUnmount(() => {
  clear()
  if (previewPin) previewPin.map = null
  map = null
})
</script>
<style scoped>
.google-map {
  width: 100%;
  height: clamp(17rem, 32vw, 26rem);
  border-radius: 14px;
  overflow: hidden;
}
.embedded {
  display: block;
  border: 0;
}
details {
  margin-top: 0.5rem;
}
.google-map :deep(.haru-map-pin) {
  position: absolute;
  z-index: 2;
  display: grid;
  place-items: center;
  width: 34px;
  height: 34px;
  transform: translate(-50%, -50%);
  border: 2px solid white;
  background: var(--pin-color, var(--color-primary));
  color: white;
  border-radius: 50%;
  font: 700 14px/1 sans-serif;
  box-shadow: 0 3px 9px #241d4d4d;
  cursor: pointer;
}
.google-map :deep(.chosen) {
  z-index: 3;
  outline: 4px solid #ffffff;
  box-shadow:
    0 0 0 7px #4f46e545,
    0 4px 12px #241d4d66;
}
.google-map :deep(.preview-marker) {
  display: block;
  border: 2px dashed var(--color-primary);
  border-radius: 15px 15px 15px 2px;
  background: #f5f1ffed;
  color: var(--color-primary);
  padding: 5px 9px;
  font-size: 0.78rem;
  font-weight: 700;
}
</style>
