<template>
  <div class="map-surface">
    <div
      v-if="mapsKey && !failed && !mapsAuthFailed"
      ref="canvas"
      class="map-canvas"
      aria-label="여행지 지도"
    ></div>
    <AlternateMap
      v-else-if="!tilesFailed || overview"
      v-bind="props"
      @select="emit('select', $event)"
      @hover="emit('hover', $event)"
      @move="emit('move', $event)"
      @center="emit('center', $event)"
      @unavailable="tilesFailed = true"
    />
    <iframe
      v-else
      :src="embedUrl"
      title="Google 여행지 지도"
      referrerpolicy="strict-origin-when-cross-origin"
    ></iframe>
    <small v-if="overview && tilesFailed" class="map-warning"
      >배경 지도를 불러오지 못해 위치만 표시합니다.</small
    >
    <div v-if="routeLine && tilesFailed && diagram.length" class="diagram">
      <strong>방문 순서 · 개략도</strong>
      <svg viewBox="0 0 240 140" aria-label="일정 방문 순서">
        <polyline
          :points="diagram.map((p) => p.x + ',' + p.y).join(' ')"
          fill="none"
          :stroke="'var(' + (routeColor || '--color-primary') + ')'"
          stroke-width="3"
        />
        <g
          v-for="p in diagram"
          :key="p.id"
          :transform="'translate(' + p.x + ' ' + p.y + ')'"
          role="button"
          tabindex="0"
          :aria-label="p.name"
          @click="emit('select', p)"
          @keydown.enter="emit('select', p)"
          @keydown.space.prevent="emit('select', p)"
        >
          <circle
            :r="selected?.id === p.id ? 16 : 12"
            :fill="'var(' + (routeColor || '--color-primary') + ')'"
            stroke="white"
            stroke-width="2"
          />
          <text text-anchor="middle" y="4" fill="white" font-size="12">{{ p.number }}</text>
        </g>
      </svg>
    </div>
  </div>
</template>
<script setup>
import { computed, ref, onMounted, onBeforeUnmount, watch, defineAsyncComponent } from 'vue'
import { loadGoogleMaps, mapsKey, mapsAuthFailed } from '@/services/googleMaps'
import { meters } from '@/stores/exploreTray'
const tilesFailed = ref(false)
const AlternateMap = defineAsyncComponent(() => import('./AlternateMap.vue'))

const props = defineProps({
  places: Array,
  selected: Object,
  hovered: String,
  fitKey: String,
  routeLine: Boolean,
  overview: Boolean,
  routeColor: String,
})
const emit = defineEmits(['select', 'hover', 'move', 'center'])
const canvas = ref(null),
  failed = ref(false)
const valid = (p) => Number.isFinite(p?.lat) && Number.isFinite(p?.lng)
const diagram = computed(() => {
  const points = props.places.map((p, i) => ({ ...p, number: i + 1 })).filter(valid)
  const xs = points.map((p) => p.lng),
    ys = points.map((p) => p.lat)
  const left = Math.min(...xs),
    top = Math.max(...ys)
  const width = Math.max(...xs) - left,
    height = top - Math.min(...ys)
  return points.map((p) => ({
    ...p,
    x: width ? 20 + (200 * (p.lng - left)) / width : 120,
    y: height ? 20 + (100 * (top - p.lat)) / height : 70,
  }))
})
const embedUrl = computed(() => {
  const p = valid(props.selected) ? props.selected : props.places.find(valid)
  return (
    'https://maps.google.com/maps?' +
    new URLSearchParams({
      ...(p ? { q: p.lat + ',' + p.lng } : { ll: '36.3,127.7' }),
      z: p ? '14' : '7',
      hl: 'ko',
      output: 'embed',
    })
  )
})
const styles = [
  { elementType: 'geometry', stylers: [{ color: '#f3f4f6' }] },
  { elementType: 'labels.text.fill', stylers: [{ color: '#69717a' }] },
  { elementType: 'labels.text.stroke', stylers: [{ color: '#ffffff' }] },
  { featureType: 'poi', stylers: [{ visibility: 'off' }] },
  {
    featureType: 'poi.park',
    elementType: 'geometry',
    stylers: [{ visibility: 'on' }, { color: '#e4ece8' }],
  },
  { featureType: 'road', elementType: 'geometry.fill', stylers: [{ color: '#ffffff' }] },
  { featureType: 'road', elementType: 'geometry.stroke', stylers: [{ color: '#e0e2e6' }] },
  { featureType: 'transit', stylers: [{ visibility: 'off' }] },
  { featureType: 'water', elementType: 'geometry', stylers: [{ color: '#d7e3ea' }] },
]
let primary, onBrand
let maps,
  map,
  clusters,
  line,
  circle,
  lastFit,
  automatic = false
const pins = new Map()
function icon(active = false, cluster = false) {
  if (props.overview) {
    return {
      path: active
        ? 'M0 0C-3 -6 -15 -16 -15 -25A15 15 0 1 1 15 -25C15 -16 3 -6 0 0Z'
        : maps.SymbolPath.CIRCLE,
      scale: active ? 1 : 6,
      fillColor: active ? primary : onBrand,
      fillOpacity: 1,
      strokeColor: active ? onBrand : primary,
      strokeWeight: 2,
      labelOrigin: new maps.Point(0, -25),
    }
  }
  return {
    path: maps.SymbolPath.CIRCLE,
    scale: cluster ? 20 : active ? 19 : 15,
    fillColor: primary,
    fillOpacity: 1,
    strokeColor: active ? primary : onBrand,
    strokeWeight: cluster ? 4 : 2,
  }
}
function marker(position, text, title, cluster = false) {
  return new maps.Marker({
    position,
    title,
    icon: icon(false, cluster),
    label: { text, color: onBrand, fontWeight: '700', fontSize: '13px' },
    optimized: false,
  })
}
function highlight() {
  for (const [id, pin] of pins) {
    const active = id === props.hovered || id === props.selected?.id
    pin.setIcon(icon(active))
    if (props.overview)
      pin.setLabel(active ? { text: '●', color: onBrand, fontSize: '13px' } : null)
    pin.setZIndex(active ? 1000 : 1)
  }
}
function fit(bounds) {
  automatic = true
  if (bounds.getSouthWest().equals(bounds.getNorthEast())) {
    map.setCenter(bounds.getCenter())
    map.setZoom(15)
  } else
    map.fitBounds(
      bounds,
      props.overview
        ? { top: 48, left: 24, right: 44, bottom: 28 }
        : { top: 42, left: 42, right: 42, bottom: 75 },
    )
}
function focus() {
  circle?.setMap(null)
  circle = null
  if (!map || !valid(props.selected) || props.routeLine || props.overview) return
  circle = new maps.Circle({
    map,
    center: props.selected,
    radius: 1000,
    strokeColor: primary,
    strokeOpacity: 0.65,
    strokeWeight: 1.5,
    fillColor: primary,
    fillOpacity: 0.09,
    clickable: false,
  })
  fit(circle.getBounds())
}
function clearPins() {
  line?.setMap(null)
  line = null
  clusters?.clearMarkers()
  for (const pin of pins.values()) {
    pin.setMap(null)
    maps.event.clearInstanceListeners(pin)
  }
  pins.clear()
}
function draw() {
  if (canvas.value)
    primary = getComputedStyle(canvas.value)
      .getPropertyValue((props.routeLine && props.routeColor) || '--color-primary')
      .trim()
  if (!clusters || mapsAuthFailed.value || failed.value) return
  clearPins()
  if (props.routeLine || !props.selected) circle?.setMap(null)
  const bounds = new maps.LatLngBounds()
  props.places.forEach((p, i) => {
    if (!valid(p)) return
    const pin = marker({ lat: p.lat, lng: p.lng }, String(i + 1), p.name + ' · ' + p.category)
    pin.addListener('click', () => emit('select', p))
    pin.addListener('mouseover', () => emit('hover', p.id))
    pin.addListener('mouseout', () => emit('hover', ''))
    pins.set(p.id, pin)
    bounds.extend(pin.getPosition())
  })
  if (props.overview) {
    for (const pin of pins.values()) pin.setMap(map)
  } else if (props.routeLine) {
    const path = [...pins.values()].map((pin) => pin.getPosition())
    for (const pin of pins.values()) pin.setMap(map)
    if (path.length > 1)
      line = new maps.Polyline({
        map,
        path,
        strokeColor: primary,
        strokeWeight: 4,
        strokeOpacity: 0.85,
        clickable: false,
      })
  } else clusters.addMarkers([...pins.values()])
  if (bounds.isEmpty() && props.fitKey !== lastFit) {
    lastFit = undefined
    automatic = true
    map.setCenter({ lat: 36.3, lng: 127.7 })
    map.setZoom(7)
  }
  if (!bounds.isEmpty() && lastFit !== props.fitKey) {
    lastFit = props.fitKey
    if (valid(props.selected) && !props.routeLine && !props.overview) focus()
    else fit(bounds)
  }
  highlight()
}
function locate() {
  if (!map?.getBounds() || mapsAuthFailed.value) return
  const center = map.getCenter().toJSON()
  const area = {
    ...center,
    radius: Math.round(
      Math.max(100, Math.min(20000, meters(center, map.getBounds().getNorthEast().toJSON()))),
    ),
  }
  emit('center', area)
  if (!automatic && !props.routeLine) emit('move', area)
  automatic = false
}
onMounted(async () => {
  if (!mapsKey || mapsAuthFailed.value) return
  try {
    maps = await loadGoogleMaps()
    const { MarkerClusterer } = await import('@googlemaps/markerclusterer')
    if (!canvas.value || mapsAuthFailed.value) return
    const theme = getComputedStyle(canvas.value)
    primary = theme.getPropertyValue('--color-primary').trim()
    onBrand = theme.getPropertyValue('--color-on-brand').trim()
    automatic = true
    map = new maps.Map(canvas.value, {
      center: { lat: 36.3, lng: 127.7 },
      zoom: 7,
      styles,
      colorScheme: 'LIGHT',
      mapTypeControl: false,
      fullscreenControl: false,
      streetViewControl: false,
      clickableIcons: false,
      gestureHandling: 'greedy',
    })
    clusters = new MarkerClusterer({
      map,
      renderer: {
        render: ({ count, position }) => marker(position, String(count), count + '곳 확대', true),
      },
    })
    map.addListener('idle', locate)
    draw()
  } catch {
    failed.value = true
  }
})
watch([() => props.places, () => props.fitKey, () => props.routeLine], draw)
watch(
  () => props.selected,
  () => {
    focus()
    highlight()
  },
)
watch(() => props.hovered, highlight)
function dispose() {
  clusters?.setMap(null)
  clusters = null
  clearPins()
  circle?.setMap(null)
  circle = null
  if (map) maps.event.clearInstanceListeners(map)
  map = null
}
watch([mapsAuthFailed, failed], ([authError, loadError]) => {
  if (authError || loadError) dispose()
})
onBeforeUnmount(dispose)
</script>
<style scoped>
.map-warning {
  position: absolute;
  bottom: 22px;
  left: 6px;
  z-index: 1000;
  background: white;
  padding: 3px;
}
.map-surface {
  isolation: isolate;
  position: relative;
}
.diagram {
  position: absolute;
  top: 12px;
  right: 12px;
  width: min(240px, 48%);
  padding: 10px;
  border-radius: 14px;
  background: white;
  font-size: 12px;
  box-shadow: 0 3px 16px #24203418;
}
.diagram svg {
  display: block;
  width: 100%;
}
.diagram g {
  cursor: pointer;
}
.map-surface,
.map-canvas,
iframe {
  height: 100%;
  width: 100%;
  border: 0;
  display: block;
  background: #f3f4f6;
}
</style>
