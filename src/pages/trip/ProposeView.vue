<template>
  <PageHero
    title="여행방에 장소 제안"
    description="탐색에서 고른 장소를 여행방 투표판에 올리세요."
  />

  <RequestState
    v-if="!draft.place"
    empty
    empty-title="제안할 장소를 먼저 골라 주세요"
    empty-text="여행 탐색에서 마음에 드는 장소를 선택하세요."
    ><RouterLink
      class="button-link"
      :to="{ path: '/explore', query: { tripId: route.query.tripId } }"
      >여행지 탐색</RouterLink
    ></RequestState
  >
  <form v-else class="stack" @submit.prevent="submit">
    <div class="two-columns">
      <div class="boxed-field">
        <span class="field-label">선택한 장소</span>
        <h3>{{ draft.place.title }} · {{ typeName(draft.place.contentTypeId) }}</h3>
        <p>
          {{ draft.place.address || areaName(draft.place.areaCode) }} · 기본 체류
          {{ draft.place.minutes || 60 }}분
        </p>
      </div>
      <div class="boxed-field">
        <label class="field-label" for="proposal-trip">여행방 선택</label
        ><select id="proposal-trip" v-model="tripId" :disabled="loading" required>
          <option value="" disabled>여행방을 선택하세요</option>
          <option v-for="trip in trips" :key="trip.id" :value="String(trip.id)">
            {{ trip.title }}
          </option>
        </select>
      </div>
    </div>
    <RequestState
      :loading="loading"
      :error="loadError"
      :empty="!loading && !loadError && !trips.length"
      empty-title="참여 중인 여행방이 없어요"
      empty-text="먼저 여행방을 만들거나 초대 코드로 참여해 주세요."
      @retry="load"
      ><RouterLink class="text-button" to="/trips/new">여행방 만들기</RouterLink></RequestState
    >
    <BaseButton
      v-if="trips.length < total"
      variant="secondary"
      :disabled="loading"
      @click="loadMore"
      >다른 여행방 더 보기</BaseButton
    >
    <p v-if="error" class="form-error" role="alert">{{ error }}</p>
    <div class="row">
      <BaseButton type="submit" :disabled="busy || loading || !tripId">{{
        busy ? '추가 중…' : '후보에 추가'
      }}</BaseButton
      ><RouterLink v-if="tripId" class="text-button" :to="'/trips/' + tripId"
        >여행방으로</RouterLink
      >
    </div>
    <p>이미 제안된 장소는 여행방의 후보 목록에서 투표할 수 있어요.</p>
  </form>
</template>
<script setup>
import { onMounted, ref } from 'vue'
import { useRoute, useRouter } from 'vue-router'
import PageHero from '../../components/layout/PageHero.vue'
import BaseButton from '../../components/common/BaseButton.vue'
import RequestState from '../../components/common/RequestState.vue'
import { useProposalStore } from '../../stores/proposal.js'
import { tripsApi } from '../../api/trips.js'
import { typeName, areaName } from '../../config/places.js'
const draft = useProposalStore(),
  route = useRoute(),
  router = useRouter()
const tripId = ref(typeof route.query.tripId === 'string' ? route.query.tripId : '')
const trips = ref([]),
  total = ref(0),
  page = ref(1),
  error = ref(''),
  loadError = ref(''),
  loading = ref(false),
  busy = ref(false)
async function load(reset = true) {
  if (loading.value) return
  if (reset) {
    page.value = 1
    trips.value = []
  }
  loading.value = true
  loadError.value = ''
  try {
    const data = await tripsApi.list({ page: page.value, size: 20 })
    trips.value.push(...data.items)
    trips.value = [...new Map(trips.value.map((trip) => [String(trip.id), trip])).values()]
    total.value = data.totalCount
    // A trip opened from the detail page may be outside this page of the list.
    if (tripId.value && !trips.value.some((trip) => String(trip.id) === tripId.value)) {
      try {
        const selected = await tripsApi.detail(tripId.value)
        trips.value.unshift(selected)
      } catch (failure) {
        error.value = failure.message
        tripId.value = ''
      }
    }
  } catch (failure) {
    loadError.value = failure.message
    if (!reset) page.value--
  } finally {
    loading.value = false
  }
}
function loadMore() {
  page.value++
  load(false)
}
async function submit() {
  if (busy.value || !tripId.value || !draft.place) return
  busy.value = true
  error.value = ''
  try {
    await tripsApi.addCandidate(tripId.value, {
      placeId: draft.place.id,
    })
    draft.clear()
    await router.push('/trips/' + tripId.value)
  } catch (failure) {
    error.value = failure.message
  } finally {
    busy.value = false
  }
}
onMounted(() => {
  if (draft.place) load()
})
</script>
