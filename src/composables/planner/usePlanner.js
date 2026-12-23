import { computed, ref, onMounted, onBeforeUnmount, watch } from 'vue'
import { onBeforeRouteLeave, useRoute, useRouter } from 'vue-router'
import { travelApi } from '@/services/travelApi'
import { useTrip } from '@/stores/trip'
import { useRoomSession } from '@/stores/roomSession'
import { clearLoginDraft, loginWithDraft, restoredLoginDraft } from '@/services/loginDraft'
import { dateAt } from '@/pages/explore/dayRoute'
export function usePlanner() {
  const route = useRoute()
  const router = useRouter()
  const account = useRoomSession()
  const selectedRegion = ref(route.query.region)
  const region = computed(() =>
    trip.regionById(selectedRegion.value || trip.selectedRegion || 'seoul'),
  )
  const trip = useTrip(),
    query = ref(''),
    order = ref(null),
    start = ref('10:00'),
    name = ref(''),
    active = ref(null),
    notice = ref('')
  const saveOpen = ref(false),
    libraryOpen = ref(false),
    saved = ref([])
  onMounted(() => {
    if (trip.status !== 'ready') trip.load()
  })
  const defaultName = (r) => (r?.label ? r.label + ' 여행 일정' : '여행 일정')
  watch(
    region,
    (r, previous) => {
      if (r.id) trip.chooseRegion(r.id)
      if (!active.value && (!name.value || name.value === defaultName(previous)))
        name.value = defaultName(r)
    },
    { immediate: true },
  )
  if (typeof route.query.anchor === 'string') {
    order.value = [route.query.anchor]
    notice.value = '선택한 여행지를 담았어요. 출발일과 기간을 정하면 이곳을 포함한 코스를 추천해요.'
    loadAnchor(route.query.anchor)
  }
  async function loadAnchor(id) {
    await trip.loadPlaces([id]).catch(() => {})
    if (order.value?.includes(id) && !trip.places.some((p) => p.id === id))
      notice.value = '선택한 여행지를 불러오지 못했어요. 장소 담기에서 다시 골라 주세요.'
  }
  const stops = computed(() => {
    if (order.value !== null)
      return order.value
        .map((id) => trip.places.find((p) => p.id === id))
        .filter(Boolean)
        .sort((a, b) => dayOf(a.id).localeCompare(dayOf(b.id)))
    return []
  })
  const startDate = ref(''),
    endDate = ref(''),
    visitDates = ref({})
  const courseDays = ref(1)
  const preference = ref('')
  const notes = ref({})
  const stays = ref({})
  let undatedDays = null
  function applyImportedDates(first) {
    if (!undatedDays || !first) return false
    startDate.value = first
    endDate.value = dateAt(first, undatedDays.length - 1)
    visitDates.value = Object.fromEntries(
      undatedDays.flatMap((day, i) => day.places.map((p) => [p.id, dateAt(first, i)])),
    )
    undatedDays = null
    return true
  }
  const imported = route.query.from === 'tray' && router.options.history.state.exploreSchedule
  if (typeof imported === 'string') {
    try {
      const { days } = JSON.parse(imported)
      const places = days.flatMap((day) => day.places)
      trip.remember(places)
      order.value = places.map((p) => p.id)
      courseDays.value = days.length
      notes.value = Object.assign({}, ...days.map((day) => day.notes))
      stays.value = Object.assign({}, ...days.map((day) => day.stays))
      startDate.value = days[0].date
      endDate.value = days.at(-1).date
      visitDates.value = Object.fromEntries(
        days.flatMap((day) => (day.date ? day.places.map((p) => [p.id, day.date]) : [])),
      )
      if (!startDate.value) undatedDays = days
      notice.value =
        undatedDays?.length > 1
          ? '출발일을 정하면 탐색에서 담은 ' + days.length + '일 일정을 그대로 배치해요.'
          : '탐색에서 담은 일정을 가져왔어요.'
    } catch {
      notice.value = '탐색 일정을 불러오지 못했어요.'
    }
  }
  const alternatives = ref([])
  const draft = ref(null)
  const courseResult = ref(null)
  const courseSchedule = computed(() =>
    JSON.stringify([
      startDate.value,
      endDate.value,
      start.value,
      stops.value.map((place) => [place.id, dayOf(place.id), stays.value[place.id]]),
    ]),
  )
  const courseUnchanged = computed(() => courseResult.value?.schedule === courseSchedule.value)
  const courseError = ref('')
  const courseNeedsLogin = ref(false)
  const generating = ref(false)
  let courseController
  function cancelRequest() {
    courseController?.abort()
    generating.value = false
  }
  function clearCourse() {
    cancelRequest()
    draft.value = null
    alternatives.value = []
    courseResult.value = null
    courseError.value = ''
    courseNeedsLogin.value = false
  }
  function snapshot() {
    return {
      ids: [...(order.value || [])],
      dates: { ...visitDates.value },
      last: endDate.value,
      notes: { ...notes.value },
      stays: { ...stays.value },
      day: selectedDay.value,
      start: start.value,
      alternatives: alternatives.value,
      courseResult: courseResult.value,
    }
  }
  function discardCourse() {
    const old = draft.value
    if (!old) return
    clearCourse()
    order.value = old.ids
    visitDates.value = old.dates
    endDate.value = old.last
    selectedDay.value = old.day
    start.value = old.start
    notes.value = old.notes
    stays.value = old.stays
    alternatives.value = old.alternatives
    courseResult.value = old.courseResult
  }
  function applyCourse() {
    draft.value = null
    notice.value = '편집한 코스를 내 일정에 적용했어요.'
  }
  async function generateCourse(segment = null) {
    if (generating.value || !startDate.value || !region.value.id) return
    const day = selectedDay.value
    const oldIds = stops.value.map((p) => p.id)
    const scheduleBeforeRequest = courseSchedule.value
    if (segment) {
      const index = inDay.value.findIndex((p) => p.id === segment.ids[0])
      if (
        segment.day !== day ||
        index < 0 ||
        !segment.ids.every((id, i) => inDay.value[index + i]?.id === id)
      ) {
        courseError.value = '다시 추천할 구간을 선택해 주세요.'
        return
      }
    }
    const controller = (courseController = new AbortController())
    generating.value = true
    courseError.value = ''
    courseNeedsLogin.value = false
    try {
      const result = await travelApi.generateCourse(
        {
          region: region.value.id,
          startDate: segment ? day : startDate.value,
          days: segment ? 1 : courseDays.value,
          preference: segment
            ? [preference.value, segment.prompt].filter(Boolean).join(' · ')
            : preference.value,
          excludeIds: segment ? oldIds : [],
          anchorId:
            !segment && oldIds.includes(route.query.anchor) ? route.query.anchor : undefined,
        },
        controller.signal,
      )
      if (controller.signal.aborted) return
      const places = result.days.flatMap((d) => d.places)
      if (segment && courseSchedule.value !== scheduleBeforeRequest)
        throw new Error('일정이 바뀌었어요. 다시 추천할 구간을 선택해 주세요.')
      if (segment && oldIds.length - segment.ids.length + places.length > 100)
        throw new Error('일정에는 최대 100곳까지 담을 수 있어요.')
      const before = snapshot()
      trip.remember([...places, ...(result.alternatives || [])])
      draft.value ??= before
      alternatives.value = result.alternatives || []
      const ids = places.map((p) => p.id)
      if (segment) {
        const index = oldIds.indexOf(segment.ids[0])
        oldIds.splice(index, segment.ids.length, ...ids)
        order.value = oldIds
        visitDates.value = {
          ...visitDates.value,
          ...Object.fromEntries(ids.map((id) => [id, day])),
        }
      } else {
        endDate.value = result.days.at(-1).date
        order.value = ids
        notes.value = {}
        stays.value = {}
        visitDates.value = Object.fromEntries(
          result.days.flatMap((d) => d.places.map((p) => [p.id, d.date])),
        )
        selectedDay.value = result.days[0].date
      }
      courseResult.value = {
        mode: result.mode,
        explanation: result.explanation,
        notice: result.notice,
        segment: segment ? { ...segment, ids } : null,
        schedule: courseSchedule.value,
      }
      notice.value = ''
      return ids
    } catch (e) {
      if (!controller.signal.aborted) {
        courseNeedsLogin.value = e.status === 401
        if (!courseNeedsLogin.value) courseError.value = e.message
      }
    } finally {
      if (!controller.signal.aborted) generating.value = false
    }
  }
  function setDayOrder(places) {
    const days =
      selectedDay.value === 'all'
        ? []
        : stops.value.filter((p) => dayOf(p.id) !== selectedDay.value)
    order.value = [...days, ...places].map((p) => p.id)
  }
  function replacePlace(old, next) {
    if (stops.value.some((p) => p.id === next.id)) return
    visitDates.value = { ...visitDates.value, [next.id]: dayOf(old.id) }
    order.value = stops.value.map((p) => (p.id === old.id ? next.id : p.id))
    delete notes.value[next.id]
    delete stays.value[next.id]
  }
  const evidence = ref(null)
  const selectedDay = ref(startDate.value)
  watch(
    [startDate, endDate],
    ([first, last]) => {
      if (!first || selectedDay.value < first || selectedDay.value > (last || first))
        selectedDay.value = first
    },
    { flush: 'sync' },
  )
  const searchTerm = ref(''),
    searchRows = ref([]),
    searchPage = ref(1),
    hasMore = ref(false)
  const searching = ref(false),
    candidateError = ref('')
  let searchController
  const candidates = computed(() =>
    searchTerm.value
      ? searchRows.value
      : [...(evidence.value?.places || []), ...(evidence.value?.alternativePlaces || [])],
  )
  const regionLoading = ref(false),
    regionError = ref('')
  // The finder falls back to saved places of the region, so they load when it opens.
  async function loadRegionPlaces() {
    const id = region.value.id
    regionError.value = ''
    if (!id) return
    regionLoading.value = true
    try {
      await trip.loadRegionPlaces(id)
    } catch {
      if (region.value.id === id) regionError.value = '저장된 장소를 불러오지 못했어요.'
    } finally {
      if (region.value.id === id) regionLoading.value = false
    }
  }
  function clearSearch() {
    searchController?.abort()
    query.value = ''
    searchTerm.value = ''
    searchRows.value = []
    hasMore.value = false
    searching.value = false
    candidateError.value = ''
  }
  async function search(page = 1) {
    const keyword = page === 1 ? query.value.trim() : searchTerm.value
    if (!keyword) {
      clearSearch()
      return
    }
    searchController?.abort()
    const controller = (searchController = new AbortController())
    if (page === 1) {
      searchRows.value = []
      hasMore.value = false
      searchPage.value = 1
    }
    searchTerm.value = keyword
    searching.value = true
    candidateError.value = ''
    try {
      const result = await travelApi.searchPlaces(region.value.id, null, page, controller.signal, {
        keyword,
      })
      if (controller.signal.aborted) return
      trip.remember(result.places)
      searchRows.value = result.places
      searchPage.value = page
      hasMore.value = result.hasNext
    } catch (e) {
      if (!controller.signal.aborted) candidateError.value = e.message
    } finally {
      if (!controller.signal.aborted) searching.value = false
    }
  }
  const toast = ref('')
  let toastTimer
  const inDay = computed(() =>
    dateError.value || selectedDay.value === 'all'
      ? stops.value
      : stops.value.filter((p) => dayOf(p.id) === selectedDay.value),
  )
  function dayOf(id) {
    return startDate.value ? visitDates.value[id] || startDate.value : ''
  }
  const dateError = computed(() => {
    if (endDate.value && !startDate.value) return '출발일을 먼저 선택해 주세요.'
    if (endDate.value && endDate.value < startDate.value)
      return '종료일은 출발일과 같거나 이후여야 해요.'
    if (
      startDate.value &&
      stops.value.some(
        (p) =>
          visitDates.value[p.id] &&
          (!startDate.value ||
            dayOf(p.id) < startDate.value ||
            dayOf(p.id) > (endDate.value || startDate.value)),
      )
    )
      return '방문일을 선택한 여행 기간 안으로 조정해 주세요.'
    return ''
  })
  function removePlace(place) {
    order.value = stops.value.filter((p) => p.id !== place.id).map((p) => p.id)
    const dates = { ...visitDates.value }
    delete dates[place.id]
    visitDates.value = dates
    announce(place.name + ' · 일정에서 뺐어요')
  }
  function announce(message) {
    toast.value = message
    clearTimeout(toastTimer)
    toastTimer = setTimeout(() => (toast.value = ''), 3000)
  }
  function addPlace(place, beforeId = null) {
    if (dateError.value || beforeId === place.id) return
    const existing = stops.value.some((p) => p.id === place.id)
    const sameDay = existing && dayOf(place.id) === selectedDay.value
    const ids = stops.value.filter((p) => p.id !== place.id).map((p) => p.id)
    const index = beforeId ? ids.indexOf(beforeId) : ids.length
    if (index < 0) return
    ids.splice(index, 0, place.id)
    if (selectedDay.value) visitDates.value = { ...visitDates.value, [place.id]: selectedDay.value }
    order.value = ids
    announce(
      [
        selectedDay.value,
        place.name,
        sameDay ? '순서를 바꿨어요' : existing ? '방문일을 옮겼어요' : '일정에 담았습니다',
      ]
        .filter(Boolean)
        .join(' · '),
    )
  }
  function dateFields() {
    const visits = Object.fromEntries(
      stops.value.filter((p) => visitDates.value[p.id]).map((p) => [p.id, visitDates.value[p.id]]),
    )
    const forStops = (fields) =>
      Object.fromEntries(
        stops.value.filter((p) => fields[p.id] != null).map((p) => [p.id, fields[p.id]]),
      )
    return {
      stays: forStops(stays.value),
      notes: forStops(notes.value),
      startDate: startDate.value || null,
      endDate: endDate.value || startDate.value || null,
      visitDates: startDate.value ? visits : {},
    }
  }
  const preview = ref(null)
  const legs = computed(() =>
    Object.fromEntries((preview.value?.timetable || []).map((leg) => [leg.placeId, leg])),
  )
  const totals = computed(() => {
    if (!preview.value) return null
    const rows = inDay.value.map((p) => legs.value[p.id]).filter(Boolean)
    return {
      km: (rows.reduce((sum, row) => sum + row.km, 0) * 1.3).toFixed(1),
      minutes: rows.reduce((sum, row) => sum + row.travelMinutes, 0),
    }
  })
  watch(
    [
      stops,
      start,
      () => region.value.id,
      startDate,
      endDate,
      () => ({ ...visitDates.value }),
      () => ({ ...stays.value }),
    ],
    async ([places, departure, regionId], _, cleanup) => {
      let active = true
      cleanup(() => {
        active = false
      })
      preview.value = null
      if (!places.length || !departure || !regionId || dateError.value) return
      try {
        const plan = await travelApi.request('/plans/preview', 'POST', {
          ...dateFields(),
          name: '코스 미리보기',
          region: regionId,
          start: departure,
          end: '23:59',
          ids: places.map((p) => p.id),
        })
        if (active) {
          trip.issue = ''
          preview.value = plan
        }
      } catch (e) {
        if (active) trip.issue = e.message
      }
    },
    // Imported places can be ready before the watcher exists.
    { immediate: true },
  )
  function changeRegion(id) {
    clearCourse()
    regionLoading.value = false
    notes.value = {}
    stays.value = {}
    active.value = null
    saveConflict.value = false
    evidence.value = null
    toast.value = ''
    ++requestVersion
    selectedRegion.value = id
    name.value = defaultName(trip.regionById(id))
    trip.chooseRegion(id)
    router.replace({ query: { ...route.query, anchor: undefined, region: id } })
    clearSearch()
    undatedDays = null
    visitDates.value = {}
    order.value = null
    notice.value = ''
    trip.issue = ''
  }
  function markEdited() {
    notice.value = ''
  }
  function move(from, to) {
    const first = inDay.value[from]
    const last = inDay.value[to]
    if (!first || !last || first === last || dayOf(first.id) !== dayOf(last.id)) return
    const ids = stops.value.map((p) => p.id)
    const destination = ids.indexOf(last.id)
    ids.splice(ids.indexOf(first.id), 1)
    ids.splice(destination, 0, first.id)
    order.value = ids
    notice.value = ''
  }
  let requestVersion = 0
  const recommending = ref(false),
    recommendationNeedsLogin = ref(false),
    saving = ref(false),
    loadingPlans = ref(false)
  async function recommend() {
    clearSearch()
    return fetchRecommendations(evidence.value?.ids || [])
  }
  async function fetchRecommendations(previousIds) {
    if (!region.value.id) return
    const version = ++requestVersion
    recommending.value = true
    trip.issue = ''
    recommendationNeedsLogin.value = false
    try {
      const response = await travelApi.recommend({
        region: region.value.id,
        query: '',
        previousIds,
      })
      if (version !== requestVersion) return
      const { ids, places, alternativePlaces = [] } = response
      trip.remember([...places, ...alternativePlaces])
      evidence.value = response
      if (!Array.isArray(ids) || ids.some((id) => !places.some((p) => p.id === id)))
        throw new Error()
    } catch (e) {
      if (version === requestVersion) {
        recommendationNeedsLogin.value = e.status === 401
        if (!recommendationNeedsLogin.value) trip.issue = e.message
      }
    } finally {
      if (version === requestVersion) recommending.value = false
    }
  }
  watch(
    () => [region.value.id, trip.status],
    () => {
      if (
        trip.status === 'ready' &&
        region.value.id &&
        evidence.value?.places?.[0]?.region !== region.value.id
      )
        fetchRecommendations([])
    },
    { immediate: true },
  )
  onBeforeUnmount(() => {
    clearCourse()
    requestVersion++
    openingVersion++
    searchController?.abort()
    clearTimeout(toastTimer)
  })
  async function openLibrary() {
    if (loadingPlans.value) return
    libraryOpen.value = true
    loadingPlans.value = true
    saved.value = []
    trip.issue = ''
    try {
      saved.value = await travelApi.plans()
    } catch {
      trip.issue = '저장한 일정을 불러오지 못했습니다.'
    } finally {
      loadingPlans.value = false
    }
  }
  const savedVersion = ref(null)
  const saveConflict = ref(false)
  const deletingPlan = ref(null)
  async function deletePlan(item) {
    if (
      deletingPlan.value ||
      !window.confirm('“' + item.name + '” 일정을 삭제할까요? 삭제한 일정은 복구할 수 없어요.')
    )
      return
    deletingPlan.value = item.id
    trip.issue = ''
    try {
      await travelApi.deletePlan(item.id)
      notice.value = item.name + ' 일정을 삭제했어요.'
    } catch (e) {
      trip.issue = e.message
      if (e.status !== 404) return
    } finally {
      deletingPlan.value = null
    }
    saved.value = saved.value.filter((entry) => entry.id !== item.id)
    if (active.value === item.id) {
      active.value = null
      savedVersion.value = null
      lastSaved = ''
    }
  }
  const editorSnapshot = () =>
    JSON.stringify([
      !active.value && name.value === defaultName(region.value) ? '' : name.value,
      start.value,
      order.value,
      dateFields(),
    ])
  let lastSaved = !order.value ? editorSnapshot() : ''
  let leavingForLogin = false
  onMounted(async () => {
    if (!route.query.draft) return
    const path = route.fullPath
    try {
      const member = account.member || (await account.restore())
      if (route.fullPath !== path) return
      const input = restoredLoginDraft(route, member?.id)
      if (!input) return
      trip.remember(input.places)
      restore(input.plan, true)
      if (input.resume === 'recommendation') {
        preference.value = input.preference
        courseDays.value = input.courseDays
        undatedDays = input.undatedDays
        notice.value = '로그인 전에 입력한 일정과 추천 조건을 복구했어요.'
      } else {
        notice.value = '로그인 전에 편집한 일정을 복구했어요. 확인한 뒤 저장해 주세요.'
        saveOpen.value = true
      }
    } catch {
      trip.issue = '임시 일정을 불러오지 못했어요.'
    }
  })
  onBeforeRouteLeave(() => {
    if (leavingForLogin || lastSaved === editorSnapshot()) return true
    return window.confirm('저장하지 않은 일정이 있어요. 이 화면을 나갈까요?')
  })
  async function loadLatestPlan() {
    try {
      const latest = (await travelApi.plans()).find((item) => item.id === active.value)
      if (!latest) throw new Error('최신 일정을 찾지 못했어요.')
      if (!(await openPlan(latest))) return
      trip.issue = ''
      saveOpen.value = false
    } catch (failure) {
      trip.issue = failure.message
    }
  }
  function scheduleInput(asCopy = false) {
    return {
      ...dateFields(),
      id: asCopy ? null : active.value,
      version: asCopy ? undefined : savedVersion.value,
      name: name.value,
      region: region.value.id,
      start: start.value,
      ids: stops.value.map((p) => p.id),
    }
  }
  async function signInForRecommendation() {
    if (leavingForLogin || saving.value) return
    leavingForLogin = true
    try {
      await loginWithDraft(router, route, account.member?.id ?? null, {
        plan: scheduleInput(),
        places: stops.value,
        resume: 'recommendation',
        preference: preference.value,
        courseDays: courseDays.value,
        undatedDays,
      })
    } catch {
      courseError.value = '이 브라우저에서 작성 중인 일정을 보관할 수 없어요.'
    } finally {
      leavingForLogin = false
    }
  }
  async function save(asCopy = false) {
    if (saving.value || dateError.value || !startDate.value) return
    if (!asCopy && saveConflict.value) return
    saving.value = true
    trip.issue = ''
    const owner = account.member?.id ?? null
    const input = scheduleInput(asCopy)
    try {
      const plan = await travelApi.savePlan({ ...input, name: input.name.trim() }, false)
      if (!plan.id) throw new Error()
      clearLoginDraft(route, owner)
      active.value = plan.id
      savedVersion.value = plan.version
      saveConflict.value = false
      lastSaved = editorSnapshot()
      notice.value = plan.name + ' 일정을 저장했습니다.'
      saveOpen.value = false
    } catch (e) {
      trip.issue = e.message
      if (e.status === 401) {
        try {
          leavingForLogin = true
          await loginWithDraft(router, route, owner, { plan: input, places: stops.value })
        } catch {
          trip.issue = '이 브라우저에서 임시 일정을 보관할 수 없어요.'
        } finally {
          leavingForLogin = false
        }
      } else if (e.status === 409 && !asCopy) {
        saveConflict.value = true
        if (
          window.confirm('다른 곳에서 일정이 바뀌었어요. 현재 편집을 버리고 최신본을 불러올까요?')
        )
          await loadLatestPlan()
      }
    } finally {
      saving.value = false
    }
  }
  function restore(item, fromDraft = false) {
    clearCourse()
    clearSearch()
    toast.value = ''
    const regionChanged = item.region !== region.value.id
    active.value = item.id
    savedVersion.value = item.version
    saveConflict.value = false
    selectedRegion.value = item.region ?? trip.places.find((p) => p.id === item.ids[0])?.region
    if (!fromDraft)
      router.replace({ query: { ...route.query, anchor: undefined, region: selectedRegion.value } })
    name.value = item.name
    startDate.value = item.startDate || ''
    endDate.value = item.endDate || ''
    visitDates.value = { ...item.visitDates }
    notes.value = { ...item.notes }
    stays.value = { ...item.stays }
    courseDays.value =
      item.endDate && item.startDate
        ? Math.min(14, 1 + (Date.parse(item.endDate) - Date.parse(item.startDate)) / 86400000)
        : 1
    start.value = item.start
    query.value = ''
    requestVersion++
    recommending.value = false
    selectedDay.value = startDate.value
    order.value = item.ids
    undatedDays = null
    if (!fromDraft) lastSaved = editorSnapshot()
    if (!regionChanged && !evidence.value) fetchRecommendations([])
    libraryOpen.value = false
    notice.value = item.name + ' 일정을 열었습니다.'
  }
  const openingPlan = ref(null)
  let openingVersion = 0
  // Places come first: without them the schedule would look empty and could be saved that way.
  async function openPlan(item) {
    const version = ++openingVersion
    openingPlan.value = item.id
    try {
      await trip.loadPlaces(item.ids)
      if (version !== openingVersion) return false
      restore(item)
      return true
    } catch (failure) {
      if (version === openingVersion) throw failure
      return false
    } finally {
      if (version === openingVersion) openingPlan.value = null
    }
  }
  watch(libraryOpen, (open) => {
    if (open || !openingPlan.value) return
    openingVersion++
    openingPlan.value = null
  })
  async function openSaved(item) {
    if (openingPlan.value) return
    if (
      lastSaved !== editorSnapshot() &&
      !window.confirm('저장하지 않은 일정이 있어요. “' + item.name + '” 일정을 열까요?')
    )
      return
    trip.issue = ''
    try {
      await openPlan(item)
    } catch {
      trip.issue = '일정의 장소 정보를 불러오지 못했어요. 다시 시도해 주세요.'
    }
  }
  return {
    openingPlan,
    regionLoading,
    regionError,
    loadRegionPlaces,
    applyImportedDates,
    deletePlan,
    deletingPlan,
    courseDays,
    preference,
    notes,
    stays,
    alternatives,
    draft,
    courseResult,
    courseUnchanged,
    discardCourse,
    replacePlace,
    setDayOrder,
    cancelRequest,
    courseError,
    courseNeedsLogin,
    recommendationNeedsLogin,
    signInForRecommendation,
    generating,
    generateCourse,
    applyCourse,
    region,
    startDate,
    endDate,
    visitDates,
    changeRegion,
    saving,
    recommending,
    loadingPlans,
    trip,
    query,
    start,
    name,
    notice,
    saveOpen,
    libraryOpen,
    saved,
    stops,
    legs,
    totals,
    dateError,
    evidence,
    candidates,
    addPlace,
    removePlace,
    clearSearch,
    selectedDay,
    inDay,
    toast,
    searchTerm,
    searching,
    searchPage,
    hasMore,
    candidateError,
    search,
    dayOf,
    markEdited,
    move,
    recommend,

    openLibrary,
    save,
    saveConflict,
    openSaved,
  }
}
