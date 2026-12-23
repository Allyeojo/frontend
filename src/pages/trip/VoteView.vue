<script setup>
import { computed, onMounted, onBeforeUnmount, ref, watch } from 'vue'
import { useRoute } from 'vue-router'
import { travelApi } from '@/services/travelApi'
import VisitConfirmation from '@/components/trip/VisitConfirmation.vue'
import PageSection from '@/components/layout/PageSection.vue'
const route = useRoute(),
  rooms = ref([]),
  selected = ref(''),
  error = ref(''),
  loading = ref(true)
const room = computed(() => rooms.value.find((r) => r.id === selected.value))
let version = 0
async function load() {
  const seq = ++version
  error.value = ''
  try {
    const data = route.query.tripId
      ? [await travelApi.request('/rooms/' + encodeURIComponent(route.query.tripId))]
      : await travelApi.rooms()
    if (seq !== version) return
    rooms.value = data
    if (!room.value) selected.value = data[0]?.id
  } catch (e) {
    if (seq === version) error.value = e.message
  } finally {
    if (seq === version) loading.value = false
  }
}
watch(
  () => route.query.tripId,
  () => {
    rooms.value = []
    loading.value = true
    load()
  },
  { immediate: true },
)
onMounted(() => window.addEventListener('focus', load))
onBeforeUnmount(() => window.removeEventListener('focus', load))
</script>
<template>
  <PageSection title="모임 투표"
    ><p v-if="error" role="alert">{{ error }} <button @click="load">다시 시도</button></p>
    <p v-else-if="loading">투표 결과를 불러오는 중…</p>
    <template v-else-if="room"
      ><label v-if="!route.query.tripId"
        >여행방<select v-model="selected">
          <option v-for="r in rooms" :value="r.id" :key="r.id">{{ r.name }}</option>
        </select></label
      ><RouterLink :to="'/trips/' + room.id">여행방으로 돌아가기</RouterLink>
      <h2>{{ room.name }} 투표 결과</h2>
      <p v-if="!room.candidates.length">투표 후보가 없습니다.</p>
      <VisitConfirmation :room="room" @refresh="load" @confirmed="load"
    /></template>
    <p v-else>참여 중인 여행방이 없습니다.</p></PageSection
  >
</template>
