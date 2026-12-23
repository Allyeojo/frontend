import { ref, watch, onBeforeUnmount } from 'vue'
import { useTrip } from '@/stores/trip'
import { travelApi } from '@/services/travelApi'

export function useDestinations(region, category, filters) {
  const trip = useTrip(),
    destinations = ref([]),
    status = ref('loading'),
    error = ref('')
  const page = ref(1),
    hasNext = ref(false),
    ready = ref(false)
  let version = 0,
    controller
  async function loadOptions() {
    status.value = 'loading'
    try {
      if (!trip.regions.length) trip.setOptions(await travelApi.options())
      ready.value = true
    } catch (e) {
      error.value = e.message
      status.value = 'error'
    }
  }
  async function search() {
    controller?.abort()
    controller = new AbortController()
    const current = ++version
    status.value = 'loading'
    error.value = ''
    destinations.value = []
    hasNext.value = false
    try {
      const result = await travelApi.searchPlaces(
        region.value.id,
        category.value,
        page.value,
        controller.signal,
        filters.value,
      )
      if (current !== version) return
      destinations.value = trip.remember(result.places)
      hasNext.value = result.hasNext
      status.value = 'ready'
    } catch (e) {
      if (current !== version) return
      error.value = e.message
      status.value = 'error'
    }
  }
  watch(
    [() => region.value.id, category, filters],
    () => {
      page.value = 1
    },
    { flush: 'sync' },
  )
  watch([ready, () => region.value.id, category, filters, page], () => {
    if (ready.value) search()
  })
  function reload() {
    return ready.value ? search() : loadOptions()
  }
  loadOptions()
  onBeforeUnmount(() => {
    controller?.abort()
    version++
  })
  return { trip, destinations, status, error, hasNext, page, reload }
}
