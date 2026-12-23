import { computed, onMounted, ref } from 'vue'
import { travelApi } from '@/services/travelApi'
import { areaFromRegion } from '@/services/attractionAdapter'
import { roomRegionName } from '@/config/places'
import { unpack } from '../explore/dayRoute'

export function usePersonalPlans(id) {
  const loading = ref(true),
    error = ref(''),
    plans = ref([])
  const today = new Intl.DateTimeFormat('sv-SE', { timeZone: 'Asia/Seoul' }).format(new Date())
  async function load() {
    loading.value = true
    error.value = ''
    try {
      const records = (await travelApi.plans()).filter((p) => !id || id === p.id)
      const catalog = new Map()
      const ids = new Set()
      for (const p of records) {
        for (const place of p.places || []) catalog.set(place.id, place)
        for (const key of [...p.ids, p.origin, p.destination])
          if (key && !catalog.has(key)) ids.add(key)
      }
      const keys = [...ids]
      for (let i = 0; i < keys.length; i += 100) {
        const data = await travelApi.placesById(keys.slice(i, i + 100))
        for (const place of data.places) catalog.set(place.id, place)
      }
      plans.value = records.map((plan) => {
        const days = unpack(plan, catalog)
        const places = days.flatMap((d) => d.places)
        const start = plan.startDate,
          end = plan.endDate || start
        const status = !start
          ? '날짜 미정'
          : end < today
            ? '지난 여행'
            : start <= today
              ? '여행 중'
              : '여행 예정'
        const diff = (Date.parse(start) - Date.parse(today)) / 86400000
        return {
          plan,
          days,
          places,
          cover: places.find((p) => p.image) || places[0],
          status,
          origin: catalog.get(plan.origin),
          destination: catalog.get(plan.destination),
          badge: diff > 0 ? 'D-' + diff : diff === 0 ? 'D-Day' : status,
          region: roomRegionName({ region: plan.region, areaCode: areaFromRegion(plan.region) }),
          period: !start ? '날짜 미정' : start === end ? start : start + ' ~ ' + end,
          duration: days.length === 1 ? '당일치기' : days.length - 1 + '박 ' + days.length + '일',
          link: { name: 'my-trip-detail', params: { id: plan.id } },
        }
      })
    } catch (e) {
      error.value = e.message || '저장한 일정을 불러오지 못했어요.'
    } finally {
      loading.value = false
    }
  }
  onMounted(load)
  return { plans, loading, error, load, trip: computed(() => plans.value[0]) }
}
