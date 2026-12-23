import { defineStore } from 'pinia'
import { computed, ref, watch } from 'vue'

export const dayCapacity = 12
export const tripCapacity = 100

export function meters(a, b) {
  if (![a?.lat, a?.lng, b?.lat, b?.lng].every(Number.isFinite)) return Infinity
  const rad = Math.PI / 180
  const h =
    Math.sin(((b.lat - a.lat) * rad) / 2) ** 2 +
    Math.cos(a.lat * rad) * Math.cos(b.lat * rad) * Math.sin(((b.lng - a.lng) * rad) / 2) ** 2
  return 12742000 * Math.asin(Math.sqrt(Math.min(1, h)))
}
function makeDay(date, places) {
  return { date, places, start: '10:00', notes: {}, stays: {} }
}
function validDay(day) {
  return (
    Array.isArray(day?.places) &&
    day.places.length <= dayCapacity &&
    day.places.every((p) => p?.id && p.region && Number.isFinite(p.minutes))
  )
}
export const useExploreTray = defineStore('exploreTray', () => {
  const savedPlan = ref({ index: 0, days: [makeDay('', [])] })
  const draft = ref(null)
  try {
    const saved = JSON.parse(sessionStorage.getItem('haru.exploreTray') || '[]')
    if (Array.isArray(saved)) {
      savedPlan.value.days[0].places = saved
        .filter((p) => p?.id && p.region && Number.isFinite(p.minutes))
        .slice(0, dayCapacity)
    } else if (
      Array.isArray(saved?.days) &&
      saved.days[saved.index] &&
      saved.days.every(validDay)
    ) {
      savedPlan.value = saved
    }
  } catch {
    /* Storage is optional. */
  }
  watch(
    savedPlan,
    (value) => {
      try {
        sessionStorage.setItem('haru.exploreTray', JSON.stringify(value))
      } catch {
        /* Keep in memory. */
      }
    },
    { deep: true, flush: 'sync' },
  )
  const plan = computed(() => draft.value ?? savedPlan.value)
  const day = computed(() => plan.value.days[plan.value.index])
  const places = computed({
    get: () => day.value.places,
    set: (value) => {
      day.value.places = value
    },
  })
  const total = computed(() => plan.value.days.reduce((n, d) => n + d.places.length, 0))
  function previewCourse(result, request) {
    const invalid = new Error('추천 코스를 확인할 수 없어요. 다시 시도해 주세요.')
    if (!Array.isArray(result?.days) || result.days.length !== request.days) throw invalid
    const seen = new Set()
    for (const d of result.days) {
      if (!validDay(d) || !d.date) throw invalid
      for (const p of d.places) {
        if (p.region !== request.region || seen.has(p.id)) throw invalid
        seen.add(p.id)
      }
    }
    if (!seen.size || seen.size > tripCapacity) throw invalid
    draft.value = {
      index: 0,
      region: request.region,
      mode: result.mode,
      notice: result.notice,
      explanation: result.mode === 'ai' ? result.explanation : null,
      days: result.days.map((d) => makeDay(d.date, d.places)),
    }
  }
  function applyCourse() {
    if (draft.value) savedPlan.value = draft.value
    draft.value = null
  }
  function discardCourse() {
    draft.value = null
  }
  function contains(id) {
    return places.value.some((p) => p.id === id)
  }
  function inPlan(id) {
    return plan.value.days.some((d) => d.places.some((p) => p.id === id))
  }
  function remove(id) {
    places.value = places.value.filter((p) => p.id !== id)
    delete day.value.notes[id]
    delete day.value.stays[id]
    if (!draft.value && !total.value && plan.value.region) {
      savedPlan.value = { index: 0, days: [makeDay('', [])] }
    }
  }
  function move(from, to) {
    const next = places.value.slice()
    if (!next[from] || !next[to] || from === to) return
    next.splice(to, 0, next.splice(from, 1)[0])
    places.value = next
  }
  function replace(id, place) {
    const index = places.value.findIndex((p) => p.id === id)
    if (index < 0 || inPlan(place.id) || places.value[index].region !== place.region) return false
    places.value[index] = place
    delete day.value.notes[id]
    delete day.value.stays[id]
    return true
  }
  function reason(p) {
    if (contains(p.id)) return ''
    if (places.value.length >= dayCapacity) return '하루 저장 한도에 도달했어요'
    if (total.value >= tripCapacity) return '여행 전체 저장 한도에 도달했어요'
    const region = plan.value.region || places.value[0]?.region
    if (region && region !== p.region) return '같은 지역의 장소를 담아주세요'
    if (inPlan(p.id)) return '다른 일차에 담긴 장소예요'
    return ''
  }
  function toggle(p) {
    if (contains(p.id)) remove(p.id)
    else if (!reason(p)) places.value.push(p)
  }
  function itinerary() {
    const [first, ...remaining] = places.value
    if (!first) return []
    const route = [first]
    while (remaining.length) {
      const previous = route.at(-1)
      remaining.sort((a, b) => meters(previous, a) - meters(previous, b))
      route.push(remaining.shift())
    }
    return route
  }
  return {
    places,
    plan,
    day,
    total,
    draft,
    previewCourse,
    applyCourse,
    discardCourse,
    contains,
    inPlan,
    remove,
    move,
    replace,
    reason,
    toggle,
    itinerary,
  }
})
