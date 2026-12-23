<template>
  <div
    ref="canvas"
    class="alternate-map"
    :aria-label="routeLine ? '일정 방문 순서 지도' : '여행지 지도'"
  ></div>
</template>

<script setup>
import { onBeforeUnmount, onMounted, ref, watch } from 'vue'
import L from 'leaflet'
import 'leaflet/dist/leaflet.css'
import { meters } from '@/stores/exploreTray'

const props = defineProps({
  places: Array,
  selected: Object,
  hovered: String,
  routeLine: Boolean,
  overview: Boolean,
  routeColor: String,
  fitKey: String,
})
const emit = defineEmits(['select', 'hover', 'move', 'center', 'unavailable'])
const canvas = ref(null)
let map, layers, observer, lastFit, circle
const pins = new Map()
const valid = (p) => Number.isFinite(p?.lat) && Number.isFinite(p?.lng)

function highlight() {
  for (const [id, pin] of pins) {
    const active = id === props.selected?.id || id === props.hovered
    pin.getElement()?.classList.toggle('active', active)
    pin.setZIndexOffset(active ? 1000 : 0)
  }
}
function focus() {
  circle?.remove()
  circle = null
  if (!map || !valid(props.selected) || props.overview) return
  if (props.routeLine) {
    if (!map.getBounds().contains(props.selected)) map.panTo(props.selected)
  } else {
    circle = L.circle(props.selected, {
      radius: 1000,
      color: '#6d28d9',
      weight: 1,
      interactive: false,
    }).addTo(map)
    map.fitBounds(circle.getBounds(), { padding: [32, 32], animate: false })
  }
}
function draw() {
  if (!map) return
  const color = getComputedStyle(canvas.value)
    .getPropertyValue((props.routeLine && props.routeColor) || '--color-primary')
    .trim()
  canvas.value.style.setProperty('--pin', color)
  layers.clearLayers()
  pins.clear()
  const path = []
  props.places.forEach((p, i) => {
    if (!valid(p)) return
    const point = [p.lat, p.lng]
    path.push(point)
    const icon = L.divIcon({
      className: props.overview ? 'place-pin candidate-pin' : 'place-pin',
      html: props.overview ? '' : String(i + 1),
      iconSize: [32, 32],
    })
    const pin = L.marker(point, { icon, title: p.name })
      .on('click', () => emit('select', p))
      .on('mouseover', () => emit('hover', p.id))
      .on('mouseout', () => emit('hover', ''))
      .addTo(layers)
    pins.set(p.id, pin)
  })
  if (props.routeLine && path.length > 1) {
    L.polyline(path, { color, weight: 4, opacity: 0.88, interactive: false }).addTo(layers)
  }
  if (path.length && lastFit !== props.fitKey) {
    lastFit = props.fitKey
    map.fitBounds(path, { padding: [36, 44], maxZoom: 16, animate: false })
    focus()
  }
  highlight()
}
onMounted(() => {
  map = L.map(canvas.value, { zoomControl: false, attributionControl: false }).setView(
    [36.3, 127.7],
    7,
  )
  L.control.zoom({ position: 'topright' }).addTo(map)
  L.control.attribution({ prefix: false }).addTo(map)
  const tiles = L.tileLayer('https://tile.openstreetmap.org/{z}/{x}/{y}.png', {
    maxZoom: 19,
    attribution:
      '&copy; <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a> contributors',
  })
  let loaded = false
  tiles.on('tileload', () => {
    loaded = true
  })
  tiles.on('load', () => {
    if (!loaded) emit('unavailable')
  })
  layers = L.layerGroup().addTo(map)
  let manual = false
  map.on('dragstart', () => {
    manual = true
  })
  map.on('moveend', () => {
    const center = map.getCenter()
    const area = {
      lat: center.lat,
      lng: center.lng,
      radius: Math.round(
        Math.max(100, Math.min(20000, meters(center, map.getBounds().getNorthEast()))),
      ),
    }
    emit('center', area)
    if (manual && !props.routeLine) emit('move', area)
    manual = false
  })
  draw()
  tiles.addTo(map)
  observer = new ResizeObserver(() => map?.invalidateSize())
  observer.observe(canvas.value)
})
watch([() => props.places, () => props.routeLine, () => props.fitKey], draw)
watch(
  () => props.selected,
  () => {
    focus()
    highlight()
  },
)
watch(() => props.hovered, highlight)
onBeforeUnmount(() => {
  observer?.disconnect()
  map?.remove()
  map = null
})
</script>

<style scoped>
.alternate-map {
  width: 100%;
  height: 100%;
}
.alternate-map :deep(.place-pin) {
  display: grid;
  place-items: center;
  font: bold 13px system-ui;
  background: var(--pin);
  color: white;
  border: 2px solid white;
  border-radius: 50%;
  box-shadow: 0 2px 6px #27134444;
}
.alternate-map :deep(.place-pin.active) {
  background: white;
  border-color: var(--pin);
  color: var(--pin);
  box-shadow: 0 0 0 5px #6d28d944;
}
.alternate-map :deep(.candidate-pin.active),
.alternate-map :deep(.candidate-pin) {
  background: transparent;
  border: none;
  box-shadow: none;
}
.alternate-map :deep(.candidate-pin::after) {
  content: '';
  width: 10px;
  height: 10px;
  border-radius: 50%;
  background: var(--color-background);
  border: 2px solid var(--pin);
}
.alternate-map :deep(.candidate-pin.active::after) {
  width: 26px;
  height: 26px;
  transform: translateY(-20px) rotate(-45deg);
  border-radius: 50% 50% 50% 0;
  background: var(--pin);
  border-color: var(--color-on-brand);
  box-shadow: 0 1px 6px color-mix(in srgb, var(--pin) 35%, transparent);
}
.alternate-map :deep(.candidate-pin.active::before) {
  content: '';
  position: absolute;
  top: -8px;
  width: 8px;
  height: 8px;
  background: var(--color-on-brand);
  border-radius: 50%;
  z-index: 1;
}
</style>
