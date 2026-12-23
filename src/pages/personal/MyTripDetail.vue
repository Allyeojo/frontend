<script setup>
import { ref, computed } from 'vue'
import { useRoute, useRouter } from 'vue-router'
import { travelApi } from '@/services/travelApi'
import { usePersonalPlans } from './personal'
import DestinationMap from '@/components/explore/DestinationMap.vue'
import BaseModal from '@/components/common/BaseModal.vue'
import RequestState from '@/components/common/RequestState.vue'
import CourseProposal from '../planner/CourseProposal.vue'
import { pack } from '../explore/dayRoute'
import './personal.css'
const route = useRoute(),
  router = useRouter()
const { trip, loading, error, load } = usePersonalPlans(route.params.id)
const plan = computed(() => trip.value?.plan)
const index = ref(0),
  picked = ref(null),
  proposal = ref(false),
  dialog = ref(''),
  busy = ref(false),
  issue = ref(''),
  copyName = ref('')
const day = computed(() => trip.value.days[index.value])
const selected = computed(
  () => day.value.places.find((p) => p.id === picked.value) || day.value.places[0],
)
const stops = computed(() => new Map((plan.value?.timetable || []).map((s) => [s.placeId, s])))
function manage(mode) {
  issue.value = ''
  copyName.value = plan.value.name.slice(0, 94) + ' 복사본'
  dialog.value = mode
}
async function submit() {
  if (busy.value) return
  busy.value = true
  issue.value = ''
  try {
    if (dialog.value === 'delete') {
      await travelApi.deletePlan(plan.value.id)
      await router.replace({ name: 'my-trips', query: { deleted: '1' } })
    } else {
      const result = await travelApi.savePlan({
        ...pack(plan.value, trip.value.days),
        id: undefined,
        version: undefined,
        name: copyName.value.trim(),
      })
      await router.push({ name: 'my-trip-detail', params: { id: result.id } })
    }
  } catch (e) {
    issue.value = e.message
  } finally {
    busy.value = false
  }
}
function selectDay(i) {
  index.value = i
  picked.value = null
}
</script>
<template>
  <section class="personal">
    <RouterLink class="back" to="/my-trips">← 내 여행 목록</RouterLink>
    <RequestState
      v-if="loading || error || !trip"
      :loading="loading"
      :error="error"
      :empty="!trip"
      empty-title="저장된 일정을 찾을 수 없어요"
      empty-text="목록에서 다른 일정을 선택해 주세요."
      @retry="load"
    />
    <template v-else>
      <header class="dashboard-bar">
        <div>
          <div class="line">
            <span class="badge">{{ trip.region }}</span
            ><strong>{{ trip.badge }}</strong>
          </div>
          <h1>{{ plan.name }}</h1>
          <p>{{ trip.period }} · {{ trip.duration }} · 총 {{ trip.places.length }}곳</p>
        </div>
        <div class="line">
          <RouterLink
            class="action"
            :to="{ name: 'explore', query: { planId: plan.id, day: index } }"
            >일정 수정</RouterLink
          >
          <button
            class="action primary"
            @click="proposal = true"
            :disabled="trip.places.some((p) => p.missing)"
          >
            여행담에 제안하기
          </button>
        </div>
      </header>
      <div class="line tabs" role="group" aria-label="여행 일차">
        <button
          v-for="(d, i) in trip.days"
          :key="i"
          class="action"
          :aria-pressed="index === i"
          @click="selectDay(i)"
        >
          Day {{ i + 1 }} {{ d.date.slice(5).replace('-', '/') }}
        </button>
      </div>
      <div class="split">
        <section class="surface">
          <h2>
            방문 일정 <small>{{ day.places.length }}곳</small>
          </h2>
          <p v-if="trip.origin && index === 0">출발 · {{ trip.origin.name }}</p>
          <p v-if="!day.places.length">이날은 아직 담은 장소가 없어요.</p>
          <ol>
            <li v-for="(place, i) in day.places" :key="place.id">
              <small v-if="stops.get(place.id)?.travelMinutes" class="walk"
                >예상 도보 {{ stops.get(place.id).travelMinutes }}분</small
              >
              <button
                class="stop"
                :aria-pressed="selected?.id === place.id"
                @click="picked = place.id"
              >
                <span class="number">{{ i + 1 }}</span>
                <span
                  ><small v-if="stops.has(place.id)"
                    >{{ stops.get(place.id).arrival }} – {{ stops.get(place.id).departure }} · 체류
                    {{ stops.get(place.id).stay }}분</small
                  >
                  <strong>{{ place.name }}</strong>
                  <small>{{ place.category }}</small>
                  <span class="memo" v-if="plan.notes?.[place.id]">{{
                    plan.notes[place.id]
                  }}</span></span
                >
              </button>
            </li>
          </ol>
          <p v-if="trip.destination && index === trip.days.length - 1">
            도착 · {{ trip.destination.name }}
          </p>
          <p v-if="plan.finish && index === trip.days.length - 1">
            예상 종료 {{ plan.finish }}
            <strong v-if="plan.overMinutes"> · {{ plan.overMinutes }}분 초과</strong>
          </p>
          <small v-if="day.places.length">이동 시간은 도보 기준 예상치예요.</small>
        </section>
        <section class="surface map-panel" v-if="selected">
          <h2>Day {{ index + 1 }} 동선</h2>
          <div
            class="map"
            v-if="day.places.some((p) => Number.isFinite(p.lat) && Number.isFinite(p.lng))"
          >
            <DestinationMap
              :places="day.places"
              :selected="selected"
              :fit-key="plan.id + '-' + index"
              route-line
              @select="picked = $event.id"
            />
          </div>
          <div class="place-info">
            <img
              v-if="selected.image"
              :key="selected.id"
              alt=""
              :src="selected.image"
              @error="$event.target.hidden = true"
            />
            <div>
              <h3>{{ selected.name }}</h3>
              <p>{{ selected.address || selected.reason }}</p>
              <a
                v-if="Number.isFinite(selected.lat) && Number.isFinite(selected.lng)"
                :href="
                  'https://www.google.com/maps/search/?api=1&query=' +
                  selected.lat +
                  ',' +
                  selected.lng
                "
                target="_blank"
                rel="noopener"
                >Google 지도에서 보기 ↗</a
              >
            </div>
          </div>
        </section>
      </div>
      <footer class="line">
        <button class="action" @click="manage('copy')">일정 복제</button
        ><button class="remove" @click="manage('delete')">일정 삭제</button>
      </footer>
      <CourseProposal
        v-if="proposal"
        :places="trip.places"
        :region="{ id: plan.region, label: trip.region }"
        :start-date="plan.startDate || ''"
        :duration="trip.days.length"
        :summary="plan.name + ' · ' + trip.period"
        @close="proposal = false"
      />
      <BaseModal
        :model-value="!!dialog"
        :title="dialog === 'delete' ? '일정 삭제' : '일정 복제'"
        :closable="!busy"
        @update:model-value="dialog = ''"
      >
        <form class="personal-actions" @submit.prevent="submit">
          <p v-if="dialog === 'delete'">
            ‘{{ plan.name }}’ 일정을 삭제할까요? 삭제한 일정은 복구할 수 없어요.
          </p>
          <label v-else>새 일정 이름<input v-model="copyName" required maxlength="100" /></label>
          <p v-if="issue" role="alert">{{ issue }}</p>
          <div class="line">
            <button type="button" class="action" :disabled="busy" @click="dialog = ''">취소</button
            ><button
              class="action primary"
              :disabled="busy || (dialog === 'copy' && !copyName.trim())"
            >
              {{ busy ? '처리 중…' : dialog === 'delete' ? '삭제 확인' : '복제하기' }}
            </button>
          </div>
        </form>
      </BaseModal>
    </template>
  </section>
</template>
<style scoped>
.back {
  display: inline-block;
  margin-bottom: var(--space-4);
  font-weight: 650;
  color: var(--ink-muted);
}
strong,
h2,
h3 {
  font-weight: 750;
  color: var(--color-primary);
}
h2 {
  font-size: 1.15rem;
  margin-bottom: var(--space-3);
}
p,
small {
  color: var(--ink-muted);
  font-size: 0.875rem;
}
.tabs {
  margin: var(--space-6) 0 var(--space-4);
}
.split {
  display: grid;
  grid-template-columns: minmax(0, 1fr) minmax(0, 1.15fr);
  gap: var(--space-4);
  align-items: start;
}
.surface {
  padding: var(--space-6);
}
ol {
  padding: 0;
  list-style: none;
  margin-block: var(--space-3);
}
li + li {
  margin-top: 0.5rem;
}
.stop {
  width: 100%;
  text-align: left;
  display: flex;
  gap: var(--space-3);
  padding: var(--space-3);
  background: var(--cloud);
  border: 0;
  border-radius: var(--radius-control);
  cursor: pointer;
  font: inherit;
}
.stop:hover,
.stop[aria-pressed='true'] {
  background: var(--sky);
}
.stop strong,
.memo {
  display: block;
}
.number {
  display: grid;
  place-items: center;
  background: var(--color-background);
  color: var(--color-primary);
  border-radius: 50%;
  width: 1.8rem;
  height: 1.8rem;
  flex: none;
  font-weight: 700;
}
.stop[aria-pressed='true'] .number {
  background: var(--color-primary);
  color: var(--color-on-brand);
}
.memo {
  white-space: pre-wrap;
  color: var(--color-text);
  margin-top: 0.4rem;
  font-size: 0.9rem;
}
.walk {
  display: block;
  margin: 0 0 0.5rem 1.6rem;
  border-left: 1px dashed var(--color-border-hover);
  padding-left: var(--space-4);
}
.map-panel {
  position: sticky;
  top: 5rem;
}
.map {
  height: clamp(16rem, 38vh, 26rem);
  isolation: isolate;
  border-radius: var(--radius-control);
  overflow: hidden;
}
.place-info {
  display: flex;
  align-items: center;
  gap: var(--space-3);
  margin-top: var(--space-4);
}
.place-info img {
  width: 5rem;
  height: 5rem;
  object-fit: cover;
  border-radius: var(--radius-control);
}
.place-info a {
  color: var(--color-primary);
  font-size: 0.85rem;
  text-decoration: underline;
}
footer {
  margin-top: var(--space-4);
  justify-content: flex-start;
}
.remove {
  border: 0;
  color: var(--ink-muted);
  background: none;
  cursor: pointer;
  padding: var(--space-3);
}
form input {
  display: block;
  width: 100%;
  padding: var(--space-3);
  border: 1px solid var(--color-border);
  border-radius: var(--radius-control);
}
form .line {
  display: flex;
  gap: 0.5rem;
  justify-content: end;
  margin-top: var(--space-4);
}
@media (max-width: 760px) {
  .split {
    grid-template-columns: minmax(0, 1fr);
  }
  .surface {
    padding: var(--space-4);
  }
  .map-panel {
    position: static;
  }
  .map {
    height: 15rem;
  }
}
</style>
