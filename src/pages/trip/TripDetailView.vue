<template>
  <div class="room-page">
    <RequestState :loading="loading" :error="error" @retry="load" />
    <div
      v-if="trip"
      class="travel-room"
      :class="{
        'adoption-mode': active === 1,
        'schedule-mode': active === 2,
        'chat-visible': chatOpen && (active === 1 || active === 2),
      }"
    >
      <div class="room-head">
        <header class="room-toolbar">
          <div class="room-info">
            <div class="head-line">
              <h1>{{ trip.title }}</h1>
              <span class="role">{{ trip.myRole === 'OWNER' ? '방장' : '동행인' }}</span>
            </div>
            <div class="meta">
              {{ trip.travelDate }} · {{ roomRegionName(trip) }}
              <details class="people">
                <summary :aria-label="`함께하는 사람 ${trip.memberCount}명`">
                  참여자 {{ trip.memberCount }}명 ▾
                </summary>
                <div class="people-pop">
                  <ul class="member-list">
                    <li v-for="m in members" :key="m.memberId">
                      {{ m.displayName }} · {{ m.role === 'OWNER' ? '방장' : '동행인' }}
                    </li>
                  </ul>
                  <PageControls
                    v-if="membersTotal > 20"
                    :page="membersPage"
                    :size="20"
                    :total-count="membersTotal"
                    @change="changeMembersPage"
                  />
                </div>
              </details>
            </div>
          </div>
          <div class="head-actions">
            <button
              v-if="trip.supportsRoomCollaboration"
              ref="chatTrigger"
              class="chat-toggle"
              :aria-label="chatOpen ? '채팅 닫기' : '채팅 열기'"
              :aria-expanded="chatOpen"
              aria-controls="room-chat"
              @click="toggleChat"
            >
              <TravelIcon name="여행담" /> <span>{{ chatOpen ? '채팅 닫기' : '채팅 열기' }}</span>
            </button>

            <details class="manage" ref="manage" @keydown.esc="closeMenu(true)">
              <summary aria-label="여행방 관리" title="여행방 관리">•••</summary>
              <div class="management" @click="closeMenu(true)">
                <small>{{ trip.myRole === 'OWNER' ? '방장' : '동행인' }} · 여행방 관리</small>
                <button @click="copyInvite">초대 코드 복사</button>
                <RouterLink to="/trips">여행방 목록</RouterLink>
                <RouterLink to="/chat">AI 여행 도우미</RouterLink>
                <template v-if="trip.myRole === 'OWNER'">
                  <button :disabled="roomBusy" @click="editRoom">여행방 수정</button>
                  <button class="danger" :disabled="roomBusy" @click="openRoomDialog('delete')">
                    여행방 삭제
                  </button>
                </template>
              </div>
            </details>
          </div>
        </header>
        <p v-if="copyMessage" role="status">{{ copyMessage }}</p>
        <p v-if="roomNotice" role="status">{{ roomNotice }}</p>
        <nav ref="track" class="tabs" aria-label="여행 계획 단계">
          <button
            v-for="(label, i) in tabLabels"
            :key="label"
            :aria-current="active === i ? 'step' : undefined"
            :aria-controls="'room-stage-' + i"
            :disabled="!stepAvailable(i) || balloting"
            @click="showStep(i)"
          >
            <b>{{ i + 1 }}</b
            >{{ label }}
          </button>
        </nav>
      </div>
      <Transition :name="stepDirection" mode="out-in" @after-enter="focusActiveStage">
        <BallotTransition
          v-if="balloting"
          key="ballot-transition"
          class="stage"
          :rows="ballotRows"
          @complete="finishBallot"
        />
        <section
          v-else-if="active === 0"
          id="room-stage-0"
          key="stage-0"
          class="workspace stage"
          tabindex="-1"
        >
          <VoteBoard
            ref="board"
            :room="trip"
            :active="active === 0"
            :rows="allCandidates"
            :busy="busyIds.size > 0"
            :can-delete="canDelete"
            :can-vote="canVote"
            :notice="notice"
            :error="actionError"
            :voting-status="trip.votingStatus"
            :vote-deadline="trip.voteDeadline"
            :is-owner="trip.myRole === 'OWNER'"
            :close-busy="roomBusy"
            @vote="vote"
            @remove="deleting = $event"
            @propose="openRoomDialog('proposal')"
            @close-voting="closeVoting"
          />
          <BaseModal
            v-if="roomDialog === 'proposal' && !trip.confirmedIds.length"
            :model-value="true"
            title="장소 제안"
            @update:model-value="roomDialog = ''"
          >
            <RoomProposal :room="trip" @added="proposed" />
          </BaseModal>
        </section>
        <section
          v-else-if="active === 1"
          id="room-stage-1"
          key="stage-1"
          class="stage"
          tabindex="-1"
        >
          <VisitConfirmation
            v-if="total"
            :key="trip.id"
            :room="trip"
            @refresh="refresh"
            @confirmed="confirmed"
          />
          <p v-else class="stage-card stage-body">
            후보가 등록되면 득표 순위를 확인할 수 있습니다.
          </p>
        </section>
        <section
          v-else-if="active === 2"
          id="room-stage-2"
          key="stage-2"
          class="stage"
          tabindex="-1"
        >
          <RoomSchedule
            v-if="trip.confirmedIds.length"
            :key="trip.id"
            :room="trip"
            :places="trip.places"
            @saved="scheduleCompleted"
            @draft-shared="refresh"
          />
          <p v-else class="stage-card stage-body">방문지가 확정되면 시간표를 구성할 수 있습니다.</p>
        </section>
        <section
          v-else-if="active === 3"
          id="room-stage-3"
          key="stage-3"
          class="stage"
          tabindex="-1"
        >
          <RoomFinalPlanner :key="trip.id" :room="trip" @edit="showStep(2)" />
        </section>
        <section v-else id="room-stage-4" key="stage-4" class="stage" tabindex="-1">
          <RoomPrepHub ref="prepHub" :key="trip.id" :room="trip" :places="trip.places" />
        </section>
      </Transition>
      <nav class="step-navigation" aria-label="여행 계획 단계 이동">
        <button
          type="button"
          :disabled="active === 0 || balloting"
          :aria-label="active > 0 ? '이전 단계 · ' + tabLabels[active - 1] : '이전 단계 없음'"
          @click="showStep(active - 1)"
        >
          <span aria-hidden="true">‹</span>
          <small>이전</small>
        </button>
        <button
          type="button"
          :disabled="nextDisabled || balloting"
          :aria-label="nextLabel"
          @click="nextStep"
        >
          <small>{{ nextLabel }}</small>
          <span aria-hidden="true">›</span>
        </button>
      </nav>
      <aside
        v-show="chatOpen"
        id="room-chat"
        class="floating"
        aria-label="여행방 채팅"
        @keydown.esc="toggleChat()"
      >
        <RoomChat
          v-if="trip.supportsRoomCollaboration"
          :key="trip.id"
          :room="trip"
          :visible="chatOpen"
          :compact="active === 1 || active === 2"
          :context="active === 2 ? 'schedule' : 'adoption'"
        />
        <div v-else class="step chat-unavailable">
          <h2>방 채팅</h2>
          <p role="status">현재 연결된 서버에서는 방 채팅을 사용할 수 없어요.</p>
        </div>
      </aside>
    </div>
    <BaseModal
      :model-value="roomDialog === 'edit' || roomDialog === 'delete'"
      :title="roomDialog === 'delete' ? '여행방을 삭제할까요?' : '여행방 수정'"
      @update:model-value="!$event && (roomDialog = '')"
    >
      <form v-if="roomDialog === 'edit' && trip" class="stack" @submit.prevent="saveRoom">
        <BaseInput v-model.trim="roomEdit.name" label="여행방 이름" maxlength="100" required />
        <p>여행 지역 · {{ roomRegionName(trip) }} (변경 불가)</p>
        <template v-if="datesEditable">
          <BaseInput v-model="roomEdit.startDate" label="출발일" type="date" required />
          <BaseInput
            v-model="roomEdit.endDate"
            label="도착일 (선택)"
            type="date"
            :min="roomEdit.startDate"
          />
        </template>
        <p v-else>{{ trip.travelDate }} · 방문지가 확정된 뒤에는 기간을 변경할 수 없어요.</p>
        <BaseInput
          v-model="roomEdit.voteDeadline"
          label="투표 마감 시간"
          type="datetime-local"
          required
        />
        <p v-if="roomError" class="form-error" role="alert">{{ roomError }}</p>
        <BaseButton type="submit" :disabled="roomBusy">
          {{ roomBusy ? '저장 중…' : '변경 사항 저장' }}
        </BaseButton>
      </form>
      <div v-else-if="roomDialog === 'delete' && trip" class="stack-small">
        <p>‘{{ trip.title }}’의 참여 기록, 후보, 투표, 공유 시간표와 채팅이 삭제됩니다.</p>
        <p v-if="roomError" class="form-error" role="alert">{{ roomError }}</p>
        <BaseButton variant="secondary" @click="roomDialog = ''">취소</BaseButton>
        <BaseButton class="confirm-delete" :disabled="roomBusy" @click="deleteRoom">
          {{ roomBusy ? '삭제 중…' : '여행방 삭제 확인' }}
        </BaseButton>
      </div>
    </BaseModal>
    <BaseModal
      :model-value="Boolean(deleting)"
      title="후보를 삭제할까요?"
      @update:model-value="!$event && (deleting = null)"
    >
      <div class="stack-small">
        <p>{{ deleting?.place.title }} 후보와 투표 정보가 삭제됩니다.</p>
        <p v-if="actionError" class="form-error" role="alert">{{ actionError }}</p>
        <BaseButton variant="secondary" @click="deleting = null">취소</BaseButton>
        <BaseButton class="confirm-delete" :disabled="busyIds.size > 0" @click="remove"
          >삭제 확인</BaseButton
        >
      </div>
    </BaseModal>
  </div>
</template>
<script setup>
import TravelIcon from '@/components/explore/TravelIcon.vue'
import { computed, nextTick, ref, watch, onMounted, onBeforeUnmount } from 'vue'
import { useRoute, useRouter } from 'vue-router'

import RoomChat from '@/components/trip/RoomChat.vue'
import RoomProposal from '@/components/trip/RoomProposal.vue'
import VoteBoard from '@/components/trip/VoteBoard.vue'
import BaseButton from '../../components/common/BaseButton.vue'
import BaseInput from '../../components/common/BaseInput.vue'
import BaseModal from '../../components/common/BaseModal.vue'
import RequestState from '../../components/common/RequestState.vue'
import PageControls from '../../components/common/PageControls.vue'
import { candidateRows, tripsApi } from '@/api/trips'
import { roomRegionName } from '../../config/places.js'
import VisitConfirmation from '@/components/trip/VisitConfirmation.vue'
import RoomSchedule from '@/components/trip/RoomSchedule.vue'
import BallotTransition from '@/components/trip/BallotTransition.vue'
import RoomFinalPlanner from '@/components/trip/RoomFinalPlanner.vue'
import RoomPrepHub from '@/components/trip/RoomPrepHub.vue'
import { ADOPTION_CHAT_RAIL_MIN_WIDTH, shouldOpenRoomChat } from './roomChatLayout.js'
const route = useRoute()
const router = useRouter()
const active = ref(0),
  tabLabels = ['장소 제안 & 투표', '여행지 채택', 'AI 일정 조정', '여행 플래너']
const balloting = ref(false),
  ballotRows = ref([])
const stepDirection = ref('stage-forward')
const nextLabel = computed(() => {
  if (active.value === 0) {
    if (trip.value?.votingStatus === 'VOTING')
      return trip.value.myRole === 'OWNER' ? '투표 마감하고 의논하기' : '투표 마감 대기'
    return '최종 여행지 확정하기'
  }
  if (active.value === 1)
    return trip.value?.confirmedIds.length ? '시간표 만들기' : '최종 확정 대기'
  if (active.value === 2) return trip.value?.scheduleSaved ? '여행 플래너 보기' : '일정 확정 대기'
  // if (active.value === 3) return trip.value?.scheduleSaved ? '출발 준비 보기' : '일정 확정 대기'
  return '완료'
})
const prepHub = ref(null)
const nextDisabled = computed(
  () =>
    (active.value === tabLabels.length - 1 && !prepHub.value?.canFinish()) ||
    (active.value === 0 &&
      trip.value?.votingStatus === 'VOTING' &&
      trip.value.myRole !== 'OWNER') ||
    (active.value === 1 && !trip.value?.confirmedIds.length) ||
    (active.value === 2 && !trip.value?.scheduleSaved) ||
    (active.value === 3 && !trip.value?.scheduleSaved),
)
const track = ref(null)
function revealStep() {
  const el = track.value
  const current = el?.querySelector('[aria-current]')
  if (!current || el.scrollWidth <= el.clientWidth) return
  el.scrollLeft +=
    current.getBoundingClientRect().left -
    el.getBoundingClientRect().left -
    (el.clientWidth - current.offsetWidth) / 2
}
watch(active, revealStep, { flush: 'post' })
watch(
  track,
  (element, _, cleanup) => {
    if (!element) return
    const observer = new ResizeObserver(revealStep)
    observer.observe(element)
    cleanup(() => observer.disconnect())
  },
  { flush: 'post' },
)
const manage = ref(null)
function closeMenu(focus = false) {
  if (!manage.value?.open) return
  manage.value.open = false
  if (focus) manage.value.querySelector('summary').focus({ preventScroll: true })
}
function dismissMenu(event) {
  if (!manage.value?.contains(event.target)) closeMenu()
}
onMounted(() => {
  document.addEventListener('pointerdown', dismissMenu)
  document.addEventListener('focusin', dismissMenu)
})
onBeforeUnmount(() => {
  document.removeEventListener('pointerdown', dismissMenu)
  document.removeEventListener('focusin', dismissMenu)
})
const chatOpen = ref(false)
const chatTrigger = ref(null)

async function toggleChat() {
  chatOpen.value = !chatOpen.value
  await nextTick()
  const target = chatOpen.value ? document.getElementById('room-message') : chatTrigger.value
  target?.focus({ preventScroll: true })
  if (
    chatOpen.value &&
    (active.value === 1 || active.value === 2) &&
    window.innerWidth < ADOPTION_CHAT_RAIL_MIN_WIDTH
  ) {
    target?.scrollIntoView({ block: 'nearest' })
  }
}
const board = ref(null)
async function proposed(roomId, placeId, count) {
  if (roomId !== trip.value?.id) return
  roomDialog.value = ''
  actionError.value = ''
  await refresh()
  if (roomId !== trip.value?.id) return
  await nextTick()
  board.value?.select(placeId)
  notice.value = count ? count + '곳을 투표판에 올렸어요.' : '이미 제안된 장소예요.'
}
async function focusStage(id) {
  await nextTick()
  const stage = document.getElementById(id)
  stage?.focus({ preventScroll: true })
  track.value?.scrollIntoView({ block: 'nearest' })
}
function focusActiveStage() {
  focusStage('room-stage-' + active.value)
}
function stepAvailable(step) {
  if (step === 0) return true
  if (step === 1) return trip.value?.votingStatus !== 'VOTING'
  if (step === 2) return Boolean(trip.value?.confirmedIds.length)
  return Boolean(trip.value?.scheduleSaved)
}
function showStep(step) {
  if (
    balloting.value ||
    step < 0 ||
    step >= tabLabels.length ||
    step === active.value ||
    !stepAvailable(step)
  )
    return
  stepDirection.value = step > active.value ? 'stage-forward' : 'stage-back'
  // Open the discussion rail on entry; polling must not override a manual close.
  chatOpen.value = shouldOpenRoomChat(
    step,
    trip.value?.supportsRoomCollaboration,
    window.innerWidth,
  )
  active.value = step
}
function stageFor(data) {
  return data.scheduleSaved
    ? 3
    : data.confirmedIds.length
      ? 2
      : data.votingStatus === 'DISCUSSION'
        ? 1
        : 0
}
function applyRoom(data) {
  const before = trip.value
  trip.value = data
  const stage = stageFor(data)
  if (!before || before.id !== data.id) {
    active.value = stage
    chatOpen.value = shouldOpenRoomChat(stage, data.supportsRoomCollaboration, window.innerWidth)
  } else if (
    before.votingStatus === 'VOTING' &&
    data.votingStatus !== 'VOTING' &&
    active.value === 0
  ) {
    roomDialog.value = ''
    ballotRows.value = candidateRows(data)
      .filter((c) => c.voteCount > 0)
      .sort((a, b) => b.voteCount - a.voteCount)
    balloting.value = true
  } else if (!balloting.value && stage > stageFor(before) && stage > active.value) {
    showStep(stage)
  } else if (!balloting.value && stage < active.value && active.value < 4) {
    showStep(stage)
  }
}
function finishBallot() {
  if (!balloting.value) return
  balloting.value = false
  showStep(stageFor(trip.value))
}
async function closeVoting() {
  if (roomBusy.value || busyIds.value.size || trip.value?.myRole !== 'OWNER') return
  const roomId = trip.value.id
  roomBusy.value = true
  actionError.value = ''
  const id = trip.value.id
  try {
    const data = await tripsApi.closeVoting(id)
    if (trip.value?.id !== id) return
    version++
    applyRoom(data)
  } catch (failure) {
    if (trip.value?.id === id) actionError.value = failure.message
  } finally {
    roomBusy.value = false
  }
}
async function nextStep() {
  if (active.value === tabLabels.length - 1) {
    if (prepHub.value?.canFinish()) await router.push('/trips')
    return
  }
  if (active.value === 0 && trip.value.votingStatus === 'VOTING') {
    if (trip.value.myRole === 'OWNER') await closeVoting()
    return
  }
  showStep(active.value + 1)
}
async function confirmed() {
  await refresh()
  showStep(2)
}
async function scheduleCompleted() {
  await refresh()
  showStep(3)
}

const trip = ref(null),
  loading = ref(true),
  error = ref(''),
  membersPage = ref(1)
const allCandidates = computed(() =>
  trip.value
    ? candidateRows(trip.value).sort(
        (a, b) => b.voteCount - a.voteCount || a.id.localeCompare(b.id),
      )
    : [],
)
const total = computed(() => allCandidates.value.length)
const hasVote = computed(() => allCandidates.value.some((candidate) => candidate.myVoted))
const canVote = (candidate) =>
  trip.value?.votingStatus === 'VOTING' &&
  (trip.value.supportsRoomCollaboration || candidate.myVoted || !hasVote.value)
const membersTotal = computed(() => trip.value?.participants.length || 0)
const members = computed(() =>
  (trip.value?.participants || [])
    .slice((membersPage.value - 1) * 20, membersPage.value * 20)
    .map((p) => ({
      memberId: p.userId,
      displayName: p.name,
      role: p.userId === trip.value.hostId ? 'OWNER' : 'MEMBER',
    })),
)
const actionError = ref(''),
  notice = ref(''),
  copyMessage = ref(''),
  deleting = ref(null)
const busyIds = ref(new Set())
const roomDialog = ref('')
const roomEdit = ref({})
const roomBusy = ref(false)
const roomError = ref('')
const roomNotice = ref('')
const datesEditable = computed(
  () => trip.value && !trip.value.confirmedIds.length && !trip.value.scheduleSaved,
)
let version = 0
let refreshing = null
let canAutoRefresh = true
function changeMembersPage(n) {
  membersPage.value = n
}
const canDelete = (candidate) =>
  candidate.proposer.memberId === trip.value?.userId ||
  (candidate.proposer.memberId == null && trip.value?.myRole === 'OWNER')
async function refresh() {
  const seq = ++version
  refreshing = seq
  try {
    const data = await tripsApi.detail(route.params.tripId)
    if (seq !== version) return
    applyRoom(data)
    canAutoRefresh = true
    error.value = ''
  } catch (e) {
    if (seq === version) {
      canAutoRefresh = e.status == null || e.status === 408 || e.status === 429 || e.status >= 500
      if (e.status === 404) {
        trip.value = null
        roomDialog.value = ''
        error.value = '여행방을 찾을 수 없어요. 삭제됐거나 주소가 바뀌었을 수 있어요.'
      } else if (trip.value) actionError.value = e.message
      else error.value = e.message
    }
  } finally {
    if (refreshing === seq) refreshing = null
    if (seq === version) loading.value = false
  }
}
function load() {
  loading.value = true
  return refresh()
}
watch(
  () => route.params.tripId,
  () => {
    canAutoRefresh = true
    trip.value = null
    balloting.value = false
    ballotRows.value = []
    chatOpen.value = false
    membersPage.value = 1
    copyMessage.value = ''
    notice.value = ''
    actionError.value = ''
    deleting.value = null
    roomDialog.value = ''
    roomError.value = ''
    roomNotice.value = ''
    load()
  },
  { immediate: true },
)
let timer
async function sync() {
  if (document.hidden || refreshing !== null || loading.value || roomBusy.value || !canAutoRefresh)
    return
  await refresh()
}
onMounted(() => {
  window.addEventListener('focus', sync)
  timer = setInterval(sync, 5000)
})
onBeforeUnmount(() => {
  version++
  window.removeEventListener('focus', sync)
  clearInterval(timer)
  clearTimeout(copyTimer)
})
function openRoomDialog(mode) {
  roomError.value = ''
  roomDialog.value = mode
}
function editRoom() {
  const deadline = trip.value.voteDeadline ? new Date(trip.value.voteDeadline) : new Date()
  deadline.setMinutes(deadline.getMinutes() - deadline.getTimezoneOffset())
  roomEdit.value = {
    name: trip.value.title,
    startDate: trip.value.dates?.startDate ?? '',
    endDate: trip.value.dates?.endDate ?? '',
    voteDeadline: deadline.toISOString().slice(0, 16),
  }
  openRoomDialog('edit')
}
async function saveRoom() {
  if (roomBusy.value || !trip.value) return
  const id = trip.value.id
  const { name, startDate, endDate, voteDeadline } = roomEdit.value
  if (!name.trim() || (datesEditable.value && (!startDate || (endDate && endDate < startDate)))) {
    roomError.value = '여행방 이름과 날짜를 확인해 주세요.'
    return
  }
  roomBusy.value = true
  roomError.value = ''
  roomNotice.value = ''
  try {
    const updated = await tripsApi.update(id, {
      name,
      voteDeadline: voteDeadline ? new Date(voteDeadline).toISOString() : undefined,
      ...(datesEditable.value && { startDate, endDate: endDate || undefined }),
    })
    if (route.params.tripId !== id) return
    version++
    applyRoom(updated)
    roomDialog.value = ''
    roomNotice.value = '여행방 정보를 수정했어요.'
  } catch (failure) {
    if (route.params.tripId === id) {
      roomError.value =
        failure.status === 409 ? '방문지가 확정된 여행방은 기간을 바꿀 수 없어요.' : failure.message
    }
  } finally {
    roomBusy.value = false
  }
}
async function deleteRoom() {
  if (roomBusy.value || !trip.value) return
  const id = trip.value.id
  roomBusy.value = true
  roomError.value = ''
  try {
    await tripsApi.remove(id)
    if (route.params.tripId !== id) return
    version++
    roomDialog.value = ''
    await router.replace({ path: '/trips', query: { deleted: '1' } })
  } catch (failure) {
    if (route.params.tripId === id) roomError.value = failure.message
  } finally {
    roomBusy.value = false
  }
}
let copyTimer
async function vote(candidate) {
  if (busyIds.value.size || !canVote(candidate)) return
  const current = route.params.tripId
  busyIds.value.add(candidate.id)
  actionError.value = ''
  notice.value = ''
  try {
    const result = await tripsApi.vote(route.params.tripId, candidate.id, !candidate.myVoted)
    if (current === route.params.tripId) {
      await refresh()
      notice.value =
        candidate.place.title + (result.myVoted ? '에 투표했습니다.' : ' 투표를 취소했습니다.')
    }
  } catch (failure) {
    if (current === route.params.tripId) actionError.value = failure.message
  } finally {
    busyIds.value.delete(candidate.id)
  }
}
async function remove() {
  const candidate = deleting.value
  if (!candidate || busyIds.value.has(candidate.id)) return
  busyIds.value.add(candidate.id)
  actionError.value = ''
  try {
    await tripsApi.removeCandidate(route.params.tripId, candidate.id)
    deleting.value = null
    await load()
  } catch (failure) {
    actionError.value = failure.message
  } finally {
    busyIds.value.delete(candidate.id)
  }
}
async function copyInvite() {
  try {
    await navigator.clipboard.writeText(trip.value.inviteCode)
    copyMessage.value = '복사됨!'
    clearTimeout(copyTimer)
    copyTimer = setTimeout(() => (copyMessage.value = ''), 1500)
  } catch {
    copyMessage.value = '초대 코드 ' + trip.value.inviteCode
  }
}
</script>
<style scoped>
:global(#main-content.day1-scope:has(.travel-room)) {
  padding-top: 1.5rem;
  padding-bottom: var(--space-6);
}
.travel-room {
  grid-template-columns: minmax(0, 1fr);
  grid-template-areas: 'head' 'stage';
  display: grid;
  gap: 1.25rem;
  min-width: 0;
}
.room-head {
  grid-area: head;
}
.room-toolbar,
.room-info,
.head-line,
.meta,
.head-actions {
  display: flex;
  align-items: center;
  flex-wrap: wrap;
  gap: 0.65rem;
}
.room-toolbar {
  justify-content: space-between;
}
.room-head h1 {
  font-size: clamp(1.4rem, 2.5vw, 1.85rem);
  letter-spacing: -0.055em;
  overflow-wrap: anywhere;
}
.travel-room :is(h1, h2, h3) {
  font-weight: 750;
  color: var(--color-heading);
}
.meta,
.head-actions {
  font-size: 0.88rem;
}
.role,
.head-actions button {
  border: 0;
  border-radius: var(--radius-pill);
  padding: 0.4rem 0.85rem;
  color: var(--color-heading);
  background: var(--color-background-soft);
}
.room-info {
  min-width: 0;
  gap: 0.9rem;
}
.role {
  font-size: 0.75rem;
  font-weight: 650;
}
.head-actions a {
  color: var(--color-text);
}
.head-actions span:empty {
  display: none;
}
.people {
  position: relative;
}
.people summary {
  cursor: pointer;
  display: flex;
  align-items: center;
  gap: 0.35rem;
}
.people-pop {
  position: absolute;
  z-index: 4;
  min-width: 11rem;
  max-width: min(22rem, 90vw);
  padding: 1rem;
  background: var(--color-background);
  border: 1px solid var(--color-border);
  border-radius: var(--radius-control);
}
.member-list {
  list-style: none;
  padding: 0;
}
.tabs {
  display: flex;
  align-items: center;
  flex-wrap: nowrap;
  overflow-x: auto;
  scrollbar-width: thin;
  padding-block: 0.3rem;
  min-width: 0;
}
.tabs button {
  flex: 1 0 auto;
  display: flex;
  align-items: center;
  gap: 0.5rem;
  background: none;
  border: 0;
  white-space: nowrap;
  min-height: var(--control-min-size);
  color: var(--ink-muted);
  font-size: 0.875rem;
  padding: 0 0.25rem;
}
.tabs button:last-child {
  flex-grow: 0;
}
.tabs button:not(:last-child)::after {
  content: '';
  height: 1px;
  flex: 1;
  min-width: 1rem;
  background: var(--color-border-hover);
  margin-inline: 0.5rem;
}
.tabs button:focus-visible {
  outline-offset: -2px;
}
#main-content .travel-room .tabs b {
  display: grid;
  place-items: center;
  flex: none;
  width: 1.6rem;
  height: 1.6rem;
  font-family: var(--flight-type);
  font-weight: 700;
  border: 1px solid var(--color-border-hover);
  color: inherit;
  border-radius: 50%;
  box-shadow: none;
}
.tabs [aria-current] {
  font-weight: 750;
  color: var(--color-primary);
}
#main-content .travel-room .tabs [aria-current] b {
  color: var(--color-on-brand);
  background: var(--color-primary);
  border-color: var(--color-primary);
}
.tabs button:enabled:hover b {
  border-color: currentColor;
}

.room-toolbar {
  padding-bottom: 1rem;
  border-bottom: 1px solid var(--color-border);
  margin-bottom: 1rem;
}
.head-actions button {
  background: transparent;
  border: 1px solid var(--color-border);
  color: var(--color-primary);
}
#room-chat {
  min-width: 0;
  position: fixed;
  align-self: start;
}
.stage {
  min-width: 0;
  align-self: start;
  container-type: inline-size;
  grid-area: stage;
  scroll-margin-top: 7rem;
}
.stage.workspace {
  grid-column: 1 / -1;
}
.step-navigation {
  grid-column: 1/-1;
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: var(--space-3);
  padding-block: var(--space-4);
  border-top: 1px solid var(--color-border);
}
.step-navigation button {
  display: inline-flex;
  align-items: center;
  justify-content: center;
  min-height: var(--control-min-size);
  gap: 0.5rem;
  padding: 0.5rem var(--space-4);
  background: var(--color-background);
  border: 1px solid var(--color-border);
  color: var(--color-primary);
  border-radius: var(--radius-control);
}
.step-navigation button:last-child:enabled {
  background: var(--color-primary);
  color: var(--color-on-brand);
  border-color: var(--color-primary);
}
.step-navigation button:disabled {
  opacity: 0.55;
  cursor: not-allowed;
}
.step-navigation button:enabled:hover {
  box-shadow: var(--rest);
}
.step-navigation button:first-child {
  flex-shrink: 0;
}
.step-navigation small {
  font-size: 0.875rem;
  font-weight: 700;
}
.step-navigation span {
  font-size: 1.25rem;
  line-height: 1;
}

.stage-forward-enter-active,
.stage-forward-leave-active,
.stage-back-enter-active,
.stage-back-leave-active {
  transition:
    opacity 0.24s ease,
    transform 0.24s ease;
}
.stage-forward-enter-from,
.stage-back-leave-to {
  opacity: 0;
  transform: translateX(28px);
}
.stage-forward-leave-to,
.stage-back-enter-from {
  opacity: 0;
  transform: translateX(-28px);
}
@media (max-width: 640px) {
  .stage-forward-enter-from,
  .stage-back-leave-to,
  .stage-forward-leave-to,
  .stage-back-enter-from {
    transform: none;
  }
}
#room-chat.floating {
  position: fixed;
  right: var(--page-gutter);
  z-index: 12;
}
.chat-toggle {
  bottom: calc(1rem + env(safe-area-inset-bottom));
  display: inline-flex;
  align-items: center;
  gap: 0.5rem;
  padding: 0.8rem 1.15rem;
  border: 0;
  border-radius: var(--radius-pill);
  background: var(--color-primary);
  color: var(--color-on-brand);
  box-shadow: var(--lift);
  font-weight: 700;
}
.chat-toggle svg {
  width: 1.15rem;
  height: 1.15rem;
}
#room-chat.floating {
  top: auto;
  bottom: calc(6rem + env(safe-area-inset-bottom));
  width: min(25rem, 94vw, calc(100vw - 2rem));
  max-height: calc(100dvh - 6rem - env(safe-area-inset-bottom));
  overflow: auto;
  border-radius: var(--radius-card);
  box-shadow: var(--lift);
}
.chat-unavailable {
  display: grid;
  justify-items: start;
  gap: 0.75rem;
}

@media (max-width: 760px) {
  .room-info {
    gap: 0.45rem;
  }
  .people[open] {
    flex-basis: 100%;
  }
  .people-pop {
    position: static;
    overflow-wrap: anywhere;
  }
}

:global(#app:has(> main.page-inset .travel-room)) {
  --page-gutter: max(var(--space-4), calc((100vw - var(--page-width)) / 2));
}
.room-page {
  max-width: var(--page-width);
  margin-inline: auto;
}
.room-head {
  min-width: 0;
}
.room-info .meta,
.people summary,
.stage :deep(.tools h2 small),
.stage :deep(.deadline > span),
.stage :deep(.stats),
.stage :deep(.fields > b),
.stage :deep(.support),
.stage :deep(.selection-count),
.stage :deep(.hidden-count),
.stage :deep(.stamp),
.stage :deep(time),
.stage :deep(.date-divider),
.stage :deep(.summary-strip),
.stage :deep(.leg-caption),
.stage :deep(.hero-copy > span),
.stage :deep(.readiness strong) {
  font-family: var(--flight-type);
}

.travel-room {
  gap: 14px;
}
#main-content .travel-room .room-head {
  padding: 12px 18px;
  border-radius: var(--radius-card);
}
#main-content .travel-room .room-head h1 {
  font-size: 1.45rem;
}
.travel-room .room-toolbar {
  margin-bottom: 8px;
  padding-bottom: 8px;
}
.travel-room .room-info {
  display: grid;
  gap: 2px;
}
.travel-room .room-info .meta {
  font-size: 0.79rem;
}
.travel-room .head-actions {
  flex-wrap: wrap;
}
@media (min-width: 861px) and (max-height: 830px) {
  .travel-room {
    gap: 9px;
  }
  #main-content .travel-room .room-head {
    padding: 8px 14px;
  }
}
.travel-room .head-actions {
  gap: 6px;
  font-size: 0.79rem;
}
.travel-room .head-actions button {
  padding: 6px 9px;
}

.travel-room .chat-toggle {
  box-shadow: none;
}
@media (max-width: 640px) {
  #main-content .travel-room .room-head {
    padding: 10px;
  }

  .travel-room .head-actions {
    font-size: 0.73rem;
  }
  .travel-room .meta {
    font-size: 0.76rem;
  }
}

.manage {
  position: relative;
}
.manage summary {
  cursor: pointer;
  list-style: none;
  letter-spacing: 0.15em;
  display: grid;
  place-items: center;
  width: 38px;
  height: 34px;
  border-radius: var(--radius-control);
  color: var(--color-primary);
}
.manage summary::-webkit-details-marker {
  display: none;
}
.manage[open] summary,
.manage summary:hover {
  background: var(--sky);
}
.management {
  position: absolute;
  right: 0;
  top: calc(100% + 6px);
  z-index: 15;
  display: grid;
  min-width: 182px;
  padding: 8px;
  background: var(--color-background);
  border: 1px solid var(--color-border);
  border-radius: var(--radius-control);
  box-shadow: var(--lift);
}
.management small {
  padding: 6px 10px;
  color: var(--ink-muted);
}
#main-content .room-head .management :is(button, a) {
  display: block;
  background: none;
  border: 0;
  text-align: left;
  border-radius: var(--radius-control);
  font-size: 0.86rem;
  padding: 10px 12px;
  color: var(--color-primary);
}
#main-content .room-head .management :is(button, a):hover {
  background: var(--cloud);
}
#main-content .room-head .management .danger {
  border-top: 1px solid var(--color-border);
  margin-top: 6px;
  border-radius: 0;
  color: color-mix(in srgb, var(--stamp-red) 70%, var(--color-primary));
  font-weight: 700;
}
.confirm-delete {
  background: color-mix(in srgb, var(--stamp-red) 70%, var(--color-primary));
}
.room-toolbar {
  display: grid;
  grid-template-columns: minmax(0, 1fr) auto;
}
.head-actions .chat-toggle {
  border: none;
  background: transparent;
  box-shadow: none;
  color: var(--color-primary);
}
.people summary {
  font-weight: 600;
  color: var(--color-primary);
}
#main-content .travel-room .room-head {
  background: transparent;
  border: none;
  padding: 0;
  box-shadow: none;
}
.travel-room .room-toolbar {
  border-bottom: none;
}

@media (max-width: 640px) {
  .room-toolbar {
    position: relative;
    display: block;
  }
  .head-line {
    padding-right: 76px;
    min-height: 36px;
    gap: 0.35rem;
  }
  .head-actions {
    position: absolute;
    right: 0;
    top: 0;
  }
  .head-actions .chat-toggle {
    display: grid;
    place-items: center;
    min-width: 32px;
    min-height: 36px;
    padding: 0;
  }
  .chat-toggle span {
    display: none;
  }
  .travel-room:is(.adoption-mode, .schedule-mode) .room-toolbar {
    display: grid;
    grid-template-columns: minmax(0, 1fr);
    gap: 8px;
  }
  .travel-room:is(.adoption-mode, .schedule-mode) .head-line {
    padding-right: 0;
    min-height: 0;
  }
  .travel-room:is(.adoption-mode, .schedule-mode) .head-actions {
    position: static;
    justify-content: flex-end;
  }
}
@media (min-width: 900px) {
  .travel-room.chat-visible {
    grid-template-columns: minmax(0, 1fr) clamp(280px, 27vw, 320px);
    grid-template-areas: 'head head' 'stage chat';
    align-items: start;
  }
  .travel-room.chat-visible .stage {
    grid-column: auto;
  }
  .travel-room.chat-visible #room-chat.floating {
    position: sticky;
    grid-area: chat;
    align-self: start;
    top: 90px;
    bottom: auto;
    right: auto;
    width: 100%;
    max-height: calc(100dvh - 105px);
    box-shadow: none;
    z-index: 2;
  }
  .travel-room.chat-visible :deep(.stage-grid) {
    grid-template-columns: minmax(0, 1fr);
  }
}
/* The narrow adoption layout places an opened chat above the result list,
   instead of overlaying cards. */
@media (max-width: 899px) {
  .travel-room:is(.adoption-mode, .schedule-mode).chat-visible {
    grid-template-areas: 'head' 'chat' 'stage';
  }
  .travel-room:is(.adoption-mode, .schedule-mode).chat-visible #room-chat.floating {
    position: static;
    grid-area: chat;
    width: 100%;
    max-height: none;
    overflow: visible;
    box-shadow: none;
  }
}
@media (min-width: 900px) {
  .travel-room:is(.adoption-mode, .schedule-mode).chat-visible #room-chat.floating {
    /* RoomChat owns the bounded message scroller; the surrounding rail never scrolls. */
    max-height: none;
    overflow: visible;
  }
}
@media (min-width: 900px) and (max-height: 480px) {
  .travel-room:is(.adoption-mode, .schedule-mode).chat-visible #room-chat.floating {
    position: static;
  }
}
.tabs button:disabled {
  opacity: 0.45;
  cursor: not-allowed;
}
@media print {
  .room-head,
  .step-navigation,
  #room-chat {
    display: none !important;
  }
  .room-page {
    max-width: none;
  }
  .travel-room {
    display: block !important;
  }
}
</style>

<style>
.travel-room .stage-grid {
  display: grid;
  grid-template-columns: minmax(0, 1.9fr) minmax(324px, 1fr);
  gap: 16px;
  align-items: start;
}
.travel-room .stage-card {
  background: var(--color-background);
  border: 1px solid var(--color-border);
  border-radius: var(--radius-card);
  box-shadow: var(--rest);
  min-width: 0;
}
.travel-room .stage-body {
  padding: 16px 18px;
  font-size: 0.9rem;
  overflow-wrap: anywhere;
}
.travel-room .stage-heading {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 10px;
  flex-wrap: wrap;
  margin-bottom: 12px;
}
.travel-room .stage-heading h2 {
  font-size: 1.16rem;
  font-weight: 750;
  color: var(--color-heading);
}
.travel-room .stage-heading small {
  color: var(--ink-muted);
  font-size: 0.8rem;
}
.travel-room .stage-body :is(input, select) {
  accent-color: var(--color-primary);
}
.travel-room .stage-body :is(select, input:not([type='checkbox'], [type='radio'])) {
  border: 1px solid var(--color-border);
  border-radius: var(--radius-control);
  padding: 8px;
  background: var(--color-background);
  color: var(--color-primary);
  font: inherit;
  max-width: 100%;
}
.travel-room .stage-body .primary {
  background: var(--color-primary);
  color: var(--color-on-brand);
  border: 0;
  border-radius: var(--radius-control);
  padding: 12px;
  font-weight: 700;
  width: 100%;
  margin-top: 12px;
}
.travel-room .stage-body .primary:disabled {
  opacity: 0.55;
  cursor: not-allowed;
}
@media (max-width: 860px) {
  .travel-room .stage-grid {
    grid-template-columns: minmax(0, 1fr);
    gap: 12px;
  }
  .travel-room .stage-body {
    padding: 14px 12px;
  }
}
</style>
