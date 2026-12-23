<template>
  <div class="dashboard">
    <TripBgCharacters :pose="pose" />
    <section class="main-rooms" aria-label="내 여행방 목록">
      <header class="dashboard-bar">
        <div class="dashboard-title">
          <h1>내 여행방</h1>
        </div>
        <div>
          <button @click="joining = true">초대 코드로 참여</button>
          <button class="new-room" @click="creating = true">＋ 새 여행방 만들기</button>
        </div>
      </header>
      <p v-if="$route.query.deleted === '1'" role="status">여행방을 삭제했어요.</p>
      <UpcomingStrip
        v-if="!loading && !error && upcoming.length"
        :items="upcoming"
        :reduced="reduced"
        @reveal="revealRoom"
      />
      <div class="room-tools">
        <div class="room-filters" role="group" aria-label="여행방 상태">
          <button
            v-for="label in filters"
            :key="label"
            :aria-pressed="filter === label"
            @click="setFilter(label)"
          >
            {{ label }}
          </button>
        </div>
        <label class="room-search">
          <TravelIcon name="검색" />
          <input
            v-model="query"
            type="search"
            aria-label="여행방 이름 또는 지역 검색"
            placeholder="여행방 이름 또는 지역 검색"
            @input="page = 1"
          />
        </label>
      </div>
      <RequestState
        :loading="loading"
        :error="error"
        :empty="!filtered.length"
        :empty-title="
          keyword
            ? '검색 결과가 없어요'
            : total
              ? filter + '인 여행방이 없어요'
              : '아직 참여 중인 여행방이 없어요'
        "
        :empty-text="
          keyword
            ? '검색어나 여행방 상태를 바꿔 보세요.'
            : total
              ? '전체에서 다른 여행방을 확인해 보세요.'
              : '여행방을 만들거나 친구에게 받은 초대 코드로 참여하세요.'
        "
        @retry="load"
      />
      <div class="rooms" v-if="!loading && !error">
        <div
          class="ticket"
          :id="'ticket-' + trip.id"
          :class="{ highlighted: highlighted === trip.id }"
          v-for="trip in trips"
          :key="trip.id"
          @mouseenter="hovered = trip.id"
          @mouseleave="hovered = null"
          @focusin="focused = trip.id"
          @focusout="leaveTicket"
        >
          <article class="room-card" :class="{ owner: trip.myRole === 'OWNER' }">
            <div class="ticket-main">
              <div class="board-meta">
                <span>{{ roomRegionName(trip) }} · {{ trip.travelDate }}</span>
              </div>
              <RouterLink class="room-open" :to="'/trips/' + trip.id"
                ><h2>{{ trip.title }}</h2></RouterLink
              >
              <div class="group">
                <RoomAvatars :participants="trip.participants" /><span
                  >함께하는 사람 <b>{{ trip.memberCount }}명</b></span
                >
                <strong class="phase">{{ phase(trip) }}</strong>
              </div>
              <small v-if="manual?.id === trip.id" class="manual" role="status"
                >초대 코드 {{ manual.inviteCode }}</small
              >
            </div>
            <footer>
              <b>{{ trip.myRole === 'OWNER' ? '방장' : '동행인' }}</b>
              <span class="divider" aria-hidden="true"></span>
              <button @click="copy(trip)" :aria-label="trip.title + ' 초대 코드 복사'">
                <svg
                  v-if="copied !== trip.id"
                  width="14"
                  height="14"
                  viewBox="0 0 24 24"
                  fill="none"
                  stroke="currentColor"
                  stroke-width="1.8"
                  aria-hidden="true"
                >
                  <rect x="8" y="8" width="13" height="13" rx="3" />
                  <path d="M15 5V4a2 2 0 0 0-2-2H5a3 3 0 0 0-3 3v8a2 2 0 0 0 2 2h1" />
                </svg>
                <span>{{ copied === trip.id ? '✓ 복사됨' : '초대 코드 복사' }}</span>
              </button>
              <!-- <small class="stub-hint" aria-hidden="true">
                <span :class="{ current: pose === 0 }">{{ roomRegionName(trip) }} 출발</span>
                <span :class="{ current: pose === 1 }">코드로 초대</span>
                <span :class="{ current: pose === 2 }">동선 공유</span>
              </small> -->
            </footer>
          </article>
          <RouterLink
            class="trip-strip"
            :to="
              trip.confirmedIds.length || trip.votingStatus === 'DISCUSSION'
                ? '/trips/' + trip.id
                : { path: '/explore', query: { region: trip.region, tripId: trip.id } }
            "
          >
            <TravelIcon :name="trip.confirmedIds.length ? '여행코스' : '관광지'" />
            <span v-if="trip.preview">{{ trip.preview }}</span>
            <span v-else>{{ trip.title }}에 장소 담으러 가기</span>
            <b v-if="trip.preview">{{
              trip.confirmedIds.length
                ? trip.scheduleSaved
                  ? '플래너 보기'
                  : trip.scheduleDraft
                    ? '공유 초안 보기'
                    : '시간표 만들기'
                : trip.votingStatus === 'DISCUSSION'
                  ? '여행지 채택'
                  : '장소 더 담기'
            }}</b>
            <span aria-hidden="true">→</span>
          </RouterLink>
        </div>
      </div>
      <PageControls
        v-if="filtered.length > pageSize"
        :page="page"
        :size="pageSize"
        :total-count="filtered.length"
        :disabled="loading"
        @change="page = $event"
      />
    </section>
    <BaseModal title="새 여행방 만들기" check-in v-model="creating"
      ><div class="day1-scope modal-form"><CreateRoom v-if="creating" /></div
    ></BaseModal>
    <BaseModal title="초대 코드로 참여" v-model="joining"
      ><div class="day1-scope modal-form"><JoinRoom v-if="joining" /></div
    ></BaseModal>
  </div>
</template>
<script setup>
import JoinRoom from '../../components/trip/JoinRoom.vue'
import { computed, nextTick, onBeforeUnmount, onMounted, ref, watch } from 'vue'
import UpcomingStrip from '@/components/trip/UpcomingStrip.vue'
import TripBgCharacters from '@/components/trip/TripBgCharacters.vue'
import TravelIcon from '@/components/explore/TravelIcon.vue'
import BaseModal from '@/components/common/BaseModal.vue'
import CreateRoom from '@/components/trip/CreateRoom.vue'
import RoomAvatars from '@/components/trip/RoomAvatars.vue'
const creating = ref(false),
  joining = ref(false)
import RequestState from '../../components/common/RequestState.vue'
import PageControls from '../../components/common/PageControls.vue'
import { tripsApi } from '../../api/trips.js'
import { roomRegionName } from '../../config/places.js'
const allRooms = ref([]),
  page = ref(1),
  total = computed(() => allRooms.value.length),
  loading = ref(true),
  error = ref('')
const copied = ref(null),
  manual = ref(null)
const filters = ['전체', '준비 중', '확정 대기', '여행 플래너']
const filter = ref('전체')
const query = ref('')
const normalize = (value) => value.toLowerCase().replace(/\s+/g, '')
const keyword = computed(() => normalize(query.value))
const filtered = computed(() =>
  allRooms.value.filter((room) => {
    if (
      keyword.value &&
      ![room.title, roomRegionName(room)].some((value) => normalize(value).includes(keyword.value))
    )
      return false
    if (filter.value === '전체') return true
    if (filter.value === '여행 플래너') return Boolean(room.scheduleSaved)
    const waiting = phase(room) === '확정 대기'
    return filter.value === '확정 대기' ? waiting : !room.scheduleSaved && !waiting
  }),
)
const pageSize = 20
const trips = computed(() =>
  filtered.value.slice((page.value - 1) * pageSize, page.value * pageSize),
)
const highlighted = ref(null)
let highlightTimer
async function revealRoom(id) {
  if (!filtered.value.some((room) => room.id === id)) {
    query.value = ''
    setFilter('전체')
  }
  const index = filtered.value.findIndex((room) => room.id === id)
  if (index < 0) return
  page.value = Math.floor(index / pageSize) + 1
  await nextTick()
  const ticket = document.getElementById('ticket-' + id)
  if (!ticket) return
  ticket.querySelector('.room-open')?.focus({ preventScroll: true })
  ticket.scrollIntoView({ block: 'center', behavior: reduced.value ? 'instant' : 'smooth' })
  clearTimeout(highlightTimer)
  highlighted.value = id
  highlightTimer = setTimeout(() => {
    highlighted.value = null
  }, 1400)
}
function setFilter(label) {
  filter.value = label
  page.value = 1
}
function preview(room) {
  const selected = room.confirmedIds.length
    ? room.confirmedIds
    : room.candidates.map((c) => c.placeId)
  const places = new Map(room.places?.map((place) => [place.id, place.name]))
  const names = selected.map((id) => places.get(id)).filter(Boolean)
  if (!names.length)
    return room.confirmedIds.length ? '확정된 방문지 ' + room.confirmedIds.length + '곳' : ''
  return (
    (room.confirmedIds.length ? '방문지 · ' : '후보 · ') +
    names.slice(0, 2).join(' · ') +
    (names.length > 2 ? ' 외 ' + (names.length - 2) + '곳' : '')
  )
}
const koreaDate = new Intl.DateTimeFormat('sv-SE', { timeZone: 'Asia/Seoul' })
const today = ref(koreaDate.format(new Date()))
const upcoming = computed(() =>
  allRooms.value
    .map((room) => ({
      room,
      remaining: (Date.parse(room.dates?.startDate) - Date.parse(today.value)) / 86400000,
    }))
    .filter((item) => item.remaining >= 0 && item.remaining <= 14)
    .sort((a, b) => a.remaining - b.remaining),
)
let timer, clock
const pose = ref(0)
const hovered = ref(null)
const focused = ref(null)
const motion = window.matchMedia('(prefers-reduced-motion: reduce)')
const reduced = ref(motion.matches)
function motionChanged() {
  reduced.value = motion.matches
}
function leaveTicket(event) {
  if (!event.currentTarget.contains(event.relatedTarget)) focused.value = null
}
watch(trips, (rows) => {
  if (!rows.some((room) => room.id === hovered.value)) hovered.value = null
  if (!rows.some((room) => room.id === focused.value)) focused.value = null
})
watch(
  [reduced, hovered, focused],
  ([reduce, over, focus], _, cleanup) => {
    if (reduce) pose.value = 0
    if (reduce || over !== null || focus !== null) return
    const rotation = setInterval(() => {
      pose.value = (pose.value + 1) % 3
    }, 5000)
    cleanup(() => clearInterval(rotation))
  },
  { immediate: true },
)
function phase(trip) {
  if (trip.scheduleSaved) return '일정 완성'
  if (trip.scheduleDraft) return '일정 의논 중'
  if (trip.confirmedIds.length) return '시간표 준비 중'
  if (trip.votingStatus === 'DISCUSSION') return '확정 대기'
  if (!trip.candidates.length) return '장소 제안 중'
  return trip.participants.every((p) => p.placeIds?.length ?? p.placeId) ? '확정 대기' : '투표 중'
}
async function copy(trip) {
  clearTimeout(timer)
  manual.value = null
  copied.value = null
  try {
    await navigator.clipboard.writeText(trip.inviteCode)
    copied.value = trip.id
    timer = setTimeout(() => (copied.value = null), 1500)
  } catch {
    manual.value = trip
  }
}
onBeforeUnmount(() => {
  clearTimeout(highlightTimer)
  motion.removeEventListener('change', motionChanged)
  clearTimeout(timer)
  clearInterval(clock)
})
let version = 0
async function load() {
  const current = ++version
  loading.value = true
  error.value = ''
  try {
    const data = await tripsApi.all()
    if (version === current) {
      allRooms.value = data.map((room) => ({ ...room, preview: preview(room) }))
    }
  } catch (failure) {
    if (version === current) error.value = failure.message
  } finally {
    if (version === current) loading.value = false
  }
}
onMounted(() => {
  motion.addEventListener('change', motionChanged)
  load()
  clock = setInterval(() => {
    today.value = koreaDate.format(new Date())
  }, 60000)
})
</script>
<style scoped>
.dashboard {
  isolation: isolate;
}
.main-rooms,
.dashboard-bar {
  position: relative;
  z-index: 1;
}
.main-rooms {
  min-width: 0;
}
.dashboard-bar,
.dashboard-bar > div:last-child,
.group {
  display: flex;
  align-items: center;
  gap: 12px;
  flex-wrap: wrap;
}
.dashboard-bar {
  justify-content: space-between;
  margin-bottom: 16px;
}
.dashboard h1,
.dashboard h2 {
  color: var(--color-heading);
  font-weight: 750;
  letter-spacing: -0.04em;
}
.dashboard h1 span {
  font-size: 1rem;
  color: var(--color-primary);
  vertical-align: super;
  font-weight: 700;
}
.dashboard button {
  font: inherit;
  font-weight: 650;
  cursor: pointer;
  border: 0;
}
.dashboard-bar button {
  background: var(--color-secondary);
  color: var(--color-primary);
  border-radius: var(--radius-pill);
  padding: 10px 17px;
}
.dashboard-bar .new-room {
  background: var(--color-primary);
  color: var(--color-on-brand);
}
.dashboard-bar button:hover {
  filter: brightness(0.96);
}
.rooms {
  display: grid;
  grid-template-columns: repeat(2, minmax(0, 1fr));
  gap: 22px;
}
.room-tools,
.room-filters,
.room-search {
  display: flex;
  align-items: center;
  gap: 8px;
}
.room-tools {
  flex-wrap: wrap;
  justify-content: space-between;
  gap: 12px;
  margin-bottom: 20px;
}
.room-search {
  padding: 0 14px;
  min-height: 40px;
  width: min(100%, 18rem);
  background: var(--color-background);
  color: var(--color-text);
  border: 1px solid var(--color-border);
  border-radius: var(--radius-pill);
}
.room-search:focus-within {
  border-color: var(--color-primary);
  color: var(--color-primary);
}
.room-search input {
  min-width: 0;
  flex: 1;
  font: inherit;
  font-size: 14px;
  border: 0;
  outline: none;
  background: none;
  color: var(--color-text);
}
@media (max-width: 640px) {
  .room-search {
    width: 100%;
  }
}
@media (max-width: 760px) {
  .rooms {
    grid-template-columns: minmax(0, 1fr);
  }
}
.dashboard .room-filters button {
  background: var(--color-background);
  color: var(--color-text);
  border: 1px solid var(--color-border);
  padding: 7px 16px;
  border-radius: 24px;
  font-size: 14px;
}
.dashboard .room-filters button[aria-pressed='true'] {
  color: var(--color-primary);
  background: var(--color-secondary);
  border-color: var(--color-primary);
}
.trip-strip {
  display: flex;
  align-items: center;
  gap: 9px;
  margin: 7px 4px 0;
  padding: 11px 16px;
  border-radius: 12px;
  background: var(--color-background-soft);
  color: var(--color-text);
  font-size: 14px;
}
.trip-strip span:first-of-type {
  flex: 1;
  min-width: 0;
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
  font-weight: 600;
}
.trip-strip svg,
.trip-strip b,
.trip-strip span:last-child {
  flex: none;
  color: var(--color-primary);
}
.trip-strip b {
  font-size: 13px;
  font-weight: 650;
}
.trip-strip:hover {
  background: var(--color-secondary);
  color: var(--color-primary);
}
.room-card {
  display: grid;
  grid-template-columns: minmax(0, 78fr) minmax(0, 22fr);
  container-type: inline-size;
  mask:
    radial-gradient(circle at 78% 0, transparent 8px, var(--color-background) 9px) top / 100% 51%
      no-repeat,
    radial-gradient(circle at 78% 100%, transparent 8px, var(--color-background) 9px) bottom / 100%
      51% no-repeat;
  border-radius: 20px;
  background: var(--color-background);
  border: 1px solid var(--color-border);
  overflow: hidden;
  transition: border-color 0.18s;
}
.room-card:hover,
.room-card:focus-within {
  border-color: var(--color-primary);
}
.ticket.highlighted .room-card {
  border-color: var(--color-primary);
  box-shadow:
    inset 0 0 0 2px var(--color-primary),
    inset 0 0 28px var(--color-secondary);
}
.ticket-main {
  min-width: 0;
  display: grid;
  grid-template-columns: minmax(0, 1fr);
  align-content: center;
  padding: 24px clamp(16px, 5cqi, 32px);
}
.board-meta {
  color: var(--color-text);
  font-size: 13px;
  font-weight: 550;
  letter-spacing: -0.01em;
}
.room-open {
  justify-self: start;
  max-width: 100%;
  margin: 4px 0 14px;
  overflow-wrap: anywhere;
  word-break: keep-all;
}
.room-open h2 {
  font-size: clamp(21px, 4.5cqi, 26px);
  line-height: 1.35;
}
.room-open:hover h2,
.room-open:focus-visible h2 {
  color: var(--color-primary);
}
.group {
  gap: 8px;
  font-size: 13px;
  color: var(--color-text);
  letter-spacing: -0.02em;
}
.group b {
  font-weight: 700;
}
.group :deep(.avatars i) {
  background: var(--color-secondary);
  color: var(--color-primary);
}
.phase,
footer b {
  font-weight: 700;
  font-size: 12px;
  border-radius: 999px;
  line-height: 1.5;
  white-space: nowrap;
}
.phase {
  color: var(--color-primary);
  background: var(--color-secondary);
  padding: 4px 10px;
}
.manual {
  margin-top: 8px;
  color: var(--color-primary);
  overflow-wrap: anywhere;
  user-select: all;
}
footer {
  position: relative;
  display: flex;
  flex-direction: column;
  justify-content: center;
  align-items: center;
  gap: 8px;
  padding-block: 14px;
  min-height: 148px;
  background: var(--color-secondary);
  color: var(--color-primary);
  border-left: 1px dashed var(--color-border);
}
.owner footer {
  background: var(--color-primary);
  color: var(--color-on-brand);
}
.stub-hint {
  display: grid;
  width: 100%;
  min-width: 0;
  text-align: center;
  font-size: clamp(10px, 2.4cqi, 12px);
  line-height: 1.5;
  opacity: 0.9;
}
.stub-hint span {
  grid-area: 1/1;
  opacity: 0;
  transform: translateY(3px);
  white-space: nowrap;
}
.stub-hint span.current {
  opacity: 1;
  transform: translateY(0);
}
@media (prefers-reduced-motion: no-preference) {
  .stub-hint span {
    transition:
      opacity 0.4s ease,
      transform 0.4s ease;
  }
}
@media (prefers-reduced-motion: reduce) {
  .room-card {
    transition: none;
  }
}
footer::before,
footer::after {
  content: '';
  position: absolute;
  width: 20px;
  height: 20px;
  left: -0.5px;
  transform: translateX(-50%);
  border: 1px solid var(--color-border);
  border-radius: 50%;
  background: var(--color-background);
  pointer-events: none;
}
footer::before {
  top: -11px;
}
footer::after {
  bottom: -11px;
}
footer b {
  padding: 4px 13px;
  background: var(--color-background);
}
.owner footer b {
  background: color-mix(in srgb, var(--color-on-brand) 18%, var(--color-primary));
}
footer .divider {
  width: 60%;
  height: 1px;
  background: currentColor;
  opacity: 0.26;
}
.dashboard footer button {
  display: flex;
  gap: 5px;
  justify-content: center;
  align-items: center;
  padding: 5px 0;
  color: inherit;
  background: none;
  font-size: 13px;
  line-height: 1.45;
  letter-spacing: -0.03em;
  word-break: keep-all;
}
footer button:hover {
  text-decoration: underline;
  text-underline-offset: 3px;
}
footer button:focus-visible {
  outline: 2px solid currentColor;
  outline-offset: 3px;
}
.modal-form {
  padding: 0;
}
@container (max-width:460px) {
  .ticket-main {
    padding: 18px 12px;
  }
  .group {
    font-size: 12px;
    gap: 5px;
  }
  .phase {
    font-size: 11px;
    padding: 4px 7px;
  }
  .group :deep(.avatars i:not(:first-child)) {
    display: none;
  }
  .dashboard footer button {
    flex-direction: column;
    gap: 3px;
    font-size: 12px;
  }
  .dashboard footer svg {
    display: none;
  }
  footer {
    gap: 6px;
    min-height: 144px;
  }
  footer b {
    padding: 4px 9px;
  }
  .board-meta {
    font-size: 12px;
  }
}
@container (max-width: 380px) {
  .dashboard footer button span {
    max-width: 4em;
    font-weight: 650;
  }
  .ticket-main {
    padding-inline: 9px;
  }
}
@media (max-width: 480px) {
  .dashboard h1 {
    font-size: 23px;
  }
  .dashboard .room-filters button {
    padding: 6px 12px;
    font-size: 13px;
  }
  .trip-strip {
    font-size: 13px;
    padding: 10px;
    gap: 5px;
    margin-inline: 0;
  }
  .dashboard-bar > div:last-child {
    gap: 8px;
  }
  .dashboard-bar button {
    font-size: 13px;
    padding: 10px 12px;
  }
  .rooms {
    gap: 14px;
  }
  .dashboard-bar {
    margin-bottom: 20px;
  }
}
</style>
