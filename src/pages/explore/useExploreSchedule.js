import { computed, ref } from 'vue'
import { travelApi } from '../../services/travelApi.js'
import { useRoomSession } from '../../stores/roomSession.js'
import { useExploreTray, tripCapacity } from '../../stores/exploreTray.js'
import { capacity, dateAt, pack, unpack, shortestRoute } from './dayRoute.js'

export function useExploreSchedule(message) {
  const tray = useExploreTray(),
    auth = useRoomSession()
  const plans = ref([]),
    selected = ref(null),
    saving = ref(false),
    fixed = ref(true),
    undo = ref(null)
  const course = computed(() => selected.value || tray.plan)
  const days = computed(() => course.value.days)
  const index = computed(() => course.value.index)
  const places = computed(() => days.value[index.value].places)
  const region = computed(
    () => course.value.region || days.value.find((d) => d.places.length)?.places[0].region || '',
  )
  const contains = (id) => days.value.some((d) => d.places.some((p) => p.id === id))
  async function loadSaved(planId) {
    try {
      if (!auth.member) await auth.restore()
      if (!auth.member) return
      const records = (await travelApi.plans()).filter((p) => !planId || p.id === planId)
      if (!records.length) return
      const catalog = new Map()
      await Promise.all(
        [...new Set(records.map((p) => p.region))].map(async (id) => {
          const data = planId
            ? await travelApi.placesById(records[0].ids)
            : await travelApi.request('/catalog?region=' + encodeURIComponent(id))
          for (const p of data.places) catalog.set(p.id, p)
        }),
      )
      plans.value = records.map((plan) => ({
        plan,
        region: plan.region,
        index: 0,
        days: unpack(plan, catalog),
      }))
    } catch {
      message('저장된 일정 정보를 불러오지 못했어요.')
    }
  }
  function choose(i) {
    if (saving.value) return
    undo.value = null
    course.value.index = i
  }
  async function loadLatest(target, index) {
    const latest = (await travelApi.plans()).find((plan) => plan.id === target.plan.id)
    if (!latest) throw new Error('최신 일정을 찾지 못했어요.')
    const data = await travelApi.request('/catalog?region=' + encodeURIComponent(latest.region))
    target.days = unpack(latest, new Map(data.places.map((p) => [p.id, p])))
    target.plan = latest
    target.region = latest.region
    target.index = Math.min(index, target.days.length - 1)
    target.conflict = null
  }
  async function saveCopy() {
    const target = selected.value
    if (saving.value || !target?.conflict) return
    saving.value = true
    try {
      const input = pack(target.plan, target.days)
      const result = await travelApi.savePlan({
        ...input,
        id: null,
        version: undefined,
        name: input.name.slice(0, 95) + ' (복사)',
      })
      if (!result?.id || result.id === target.plan.id) throw new Error('저장을 확인하지 못했어요.')
      const copy = { plan: result, days: target.days, region: target.region, index: target.index }
      plans.value.push(copy)
      selected.value = plans.value.at(-1)
      Object.assign(target, target.conflict, { conflict: null })
      undo.value = null
      try {
        await loadLatest(target, target.index)
        message('새 일정으로 저장했어요.')
      } catch {
        message('새 일정으로 저장했어요. 원본의 최신 내용은 탐색을 다시 열어 확인해 주세요.')
      }
    } catch (e) {
      message(e.message)
    } finally {
      saving.value = false
    }
  }
  async function commit(next, i, notice, previous = null) {
    if (saving.value) return false
    const target = course.value
    const count = next.reduce((n, d) => n + d.places.length, 0)
    if (count > tripCapacity) {
      message('전체 일정에는 최대 100곳까지 저장할 수 있어요.')
      return false
    }
    if (target.plan) {
      if (!count) {
        message('저장 일정에는 한 곳 이상 남겨 주세요.')
        return false
      }
      if (target.conflict) {
        target.days = next
        target.index = i
        undo.value = previous
        return true
      }
      saving.value = true
      try {
        const payload = pack(target.plan, next)
        const result = await travelApi.savePlan(payload)
        if (result?.id !== target.plan.id) throw new Error('저장을 확인하지 못했어요.')
        target.plan = result
      } catch (e) {
        if (e.status === 409) {
          target.conflict = { days: target.days, index: target.index }
          target.days = next
          target.index = i
          if (
            window.confirm('다른 곳에서 일정이 바뀌었어요. 현재 편집을 버리고 최신본을 불러올까요?')
          ) {
            try {
              await loadLatest(target, i)
              undo.value = null
              message('최신 일정을 불러왔어요.')
              return false
            } catch (failure) {
              message(failure.message)
              return false
            }
          }
        }
        message(e.message)
        return false
      } finally {
        saving.value = false
      }
    } else target.region = count ? next.find((d) => d.places.length).places[0].region : ''
    target.index = Math.min(target.index, next.length - 1)
    target.days = next
    target.index = i
    undo.value = previous
    if (notice) message(notice)
    return true
  }
  function setPlaces(list, notice, previous) {
    const day = days.value[index.value]
    const keep = (obj) =>
      Object.fromEntries(Object.entries(obj || {}).filter(([id]) => list.some((p) => p.id === id)))
    const next = days.value.slice()
    next[index.value] = { ...day, places: list, notes: keep(day.notes), stays: keep(day.stays) }
    return commit(next, index.value, notice, previous)
  }
  function add(place) {
    if (contains(place.id)) return
    if (places.value.length >= capacity)
      return message('하루 저장 한도에 도달했어요. 다른 Day를 선택해 주세요.')
    if (region.value && place.region !== region.value)
      return message('같은 지역의 장소를 선택해 주세요.')
    return setPlaces(
      [...places.value, place],
      place.name + ' · Day ' + (index.value + 1) + '에 추가했어요.',
    )
  }
  function addForDate(place, date, recommendationDates) {
    if (contains(place.id)) return false
    if (region.value && place.region !== region.value) {
      message('같은 지역의 장소를 선택해 주세요.')
      return false
    }
    let next = days.value.slice()
    if (next.every((day) => !day.places.length && !day.date)) {
      next = recommendationDates.map((date) => ({
        date,
        places: [],
        notes: {},
        stays: {},
        start: '09:30',
      }))
    }
    const i = next.findIndex((day) => day.date === date)
    if (i < 0) {
      message('내 일정에 해당 날짜가 없어요. 여행 날짜를 맞추거나 전체 코스를 적용해 주세요.')
      return false
    }
    if (next[i].places.length >= capacity) {
      message('해당 날짜의 저장 한도에 도달했어요.')
      return false
    }
    next[i] = { ...next[i], places: [...next[i].places, place] }
    return commit(next, i, place.name + ' · Day ' + (i + 1) + '에 추가했어요.')
  }
  function remove(id) {
    return setPlaces(
      places.value.filter((p) => p.id !== id),
      '일정에서 삭제했어요.',
    )
  }
  function move(i, delta) {
    const list = places.value.slice()
    if (!list[i + delta]) return
    list.splice(i + delta, 0, ...list.splice(i, 1))
    return setPlaces(list)
  }
  function optimize() {
    const list = shortestRoute(places.value, fixed.value)
    if (!list) return message('좌표가 있는 일정에서만 동선을 정렬할 수 있어요.')
    if (list.every((p, i) => p.id === places.value[i].id))
      return message('이미 가장 짧은 순서예요.')
    return setPlaces(list, '직선거리 기준으로 동선을 정렬했어요.', places.value)
  }
  function setStartDate(start) {
    if (
      start &&
      (!/^\d{4}-\d{2}-\d{2}$/.test(start) ||
        !Number.isFinite(Date.parse(start)) ||
        dateAt(start, 0) !== start)
    )
      return message('출발일을 확인해 주세요.')
    const next = days.value.map((day, i) => ({ ...day, date: dateAt(start, i) }))
    return commit(next, index.value)
  }
  async function addDay() {
    const start = days.value[0].date
    if (days.value.length >= 14) return message('최대 14일까지 추가할 수 있어요.')
    const next = days.value.map((d, i) => ({ ...d, date: dateAt(start, i) }))
    next.push({
      date: dateAt(start, next.length),
      places: [],
      notes: {},
      stays: {},
      start: '10:00',
    })
    return commit(next, next.length - 1)
  }
  async function deleteDay() {
    if (days.value.length === 1) return
    const i = index.value
    const count = places.value.length
    if (
      !window.confirm(
        'Day ' +
          (i + 1) +
          (count ? '의 ' + count + '곳을 함께 삭제할까요?' : '은 비어 있어요. 삭제할까요?') +
          ' 이후 일차는 하루씩 앞당겨져요.',
      )
    )
      return
    const next = days.value
      .filter((_, n) => n !== i)
      .map((d, n) => ({ ...d, date: days.value[n].date }))
    return commit(next, Math.min(i, next.length - 1), '일차를 삭제했어요.')
  }
  return {
    plans,
    selected,
    loadSaved,
    days,
    index,
    places,
    region,
    contains,
    saving,
    saveCopy,
    fixed,
    undo,
    changeCourse: () => {
      undo.value = null
    },
    choose,
    add,
    addForDate,
    remove,
    move,
    optimize,
    setStartDate,
    addDay,
    deleteDay,
    restore: () => setPlaces(undo.value, '정렬을 되돌렸어요.'),
  }
}
