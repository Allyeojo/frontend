import { defineStore } from 'pinia'
import { ref } from 'vue'
import { travelApi } from '@/services/travelApi'

export const useTrip = defineStore('trip', () => {
  const regions = ref([]),
    categories = ref(['전체']),
    places = ref([]),
    status = ref('idle'),
    issue = ref('')
  const selectedRegion = ref(localStorage.getItem('haru.travel-region') || '')
  function chooseRegion(id) {
    if (!regions.value.some((r) => r.id === id)) return
    selectedRegion.value = id
    localStorage.setItem('haru.travel-region', id)
  }
  const emptyRegion = { id: '', province: '', city: '', label: '' }
  function regionById(id) {
    return regions.value.find((r) => r.id === (id || selectedRegion.value)) ?? emptyRegion
  }
  function setOptions(data) {
    regions.value = data.regions
    if (!regions.value.some((r) => r.id === selectedRegion.value)) selectedRegion.value = ''
    categories.value = [...new Set(['전체', ...data.categories])]
  }
  function remember(rows) {
    const points = rows.map((p) => {
      if (
        !p.id ||
        !p.name ||
        !Number.isFinite(p.lat) ||
        !Number.isFinite(p.lng) ||
        !Number.isFinite(p.minutes)
      )
        throw new Error()
      return p
    })
    // The schematic uses positions relative to the region when the API supplies only GPS coordinates.
    for (const r of regions.value) {
      const group = points.filter((p) => p.region === r.id)
      if (!group.length) continue
      const lats = group.map((p) => p.lat),
        lngs = group.map((p) => p.lng)
      const south = Math.min(...lats),
        north = Math.max(...lats),
        west = Math.min(...lngs),
        east = Math.max(...lngs)
      for (const p of group) {
        p.x ??= east === west ? 50 : 20 + (60 * (p.lng - west)) / (east - west)
        p.y ??= north === south ? 50 : 20 + (55 * (north - p.lat)) / (north - south)
      }
    }
    const indexed = new Map(places.value.map((p) => [p.id, p]))
    points.forEach((p) => indexed.set(p.id, p))
    places.value = Array.from(indexed.values())
    return points
  }
  async function load() {
    if (status.value === 'loading') return
    status.value = 'loading'
    try {
      const data = await travelApi.options()
      if (!Array.isArray(data.regions) || !Array.isArray(data.categories)) throw new Error()
      setOptions(data)
      status.value = 'ready'
    } catch {
      status.value = 'error'
    }
  }
  // Fetches only the places that are not in the store yet.
  async function loadPlaces(ids) {
    const known = new Set(places.value.map((p) => p.id))
    const missing = [...new Set(ids)].filter((id) => !known.has(id))
    if (missing.length) remember((await travelApi.placesById(missing)).places)
  }
  const regionLoads = new Map()
  function loadRegionPlaces(id) {
    if (!regionLoads.has(id)) {
      const request = travelApi.regionPlaces(id).then((data) => remember(data.places))
      request.catch(() => regionLoads.delete(id))
      regionLoads.set(id, request)
    }
    return regionLoads.get(id)
  }
  return {
    regions,
    categories,
    places,
    status,
    issue,
    selectedRegion,
    chooseRegion,
    setOptions,
    remember,
    regionById,
    load,
    loadPlaces,
    loadRegionPlaces,
  }
})
