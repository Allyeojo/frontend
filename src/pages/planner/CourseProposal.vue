<script setup>
import { computed, onMounted, ref, watch } from 'vue'
import ProposalTicket from './ProposalTicket.vue'
import BaseModal from '@/components/common/BaseModal.vue'
import BaseButton from '@/components/common/BaseButton.vue'
import { tripsApi } from '@/api/trips'
import { useRoomSession } from '@/stores/roomSession'
import { useRoute, useRouter } from 'vue-router'

const props = defineProps({
  places: Array,
  region: Object,
  startDate: String,
  duration: Number,
  summary: String,
})
const emit = defineEmits(['close', 'submitted'])
const session = useRoomSession()
const route = useRoute()
const router = useRouter()
const explore = computed(() => ['explore', 'my-trip-detail'].includes(route.name))
const sending = ref(false)
const loginTarget = computed(() => ({
  path: '/login',
  query: {
    next: router.resolve({ path: route.path, query: route.query, hash: '#proposal' }).fullPath,
  },
}))
const rooms = ref([])
const selected = ref(null)
const reason = ref(
  props.summary
    ? [props.summary, props.places.map((p, i) => i + 1 + '. ' + p.name).join(' → ')]
        .join(' · ')
        .slice(0, 500)
    : '',
)
const loading = ref(false)
const saving = ref(false)
const error = ref('')
const loadError = ref('')
const creating = ref(false)
const title = ref(props.region.label + ' 여행')
const departure = ref(props.startDate || '')
const end = ref('')
watch(
  departure,
  () => {
    if (!departure.value) {
      end.value = ''
      return
    }
    const date = new Date(departure.value + 'T00:00:00Z')
    date.setUTCDate(date.getUTCDate() + props.duration - 1)
    end.value = date.toISOString().slice(0, 10)
  },
  { immediate: true },
)
function toggleCreation() {
  creating.value = !creating.value
  error.value = ''
}
const createdId = ref('')
const added = ref(null)
const ids = [...new Set(props.places.map((p) => p.id))]
const options = computed(() =>
  rooms.value.map((room) => {
    const existing = new Set(room.candidates.map((c) => c.placeId))
    const count = ids.filter((id) => !existing.has(id)).length
    const disabled = room.confirmedIds.length ? '방문지 확정' : !count ? '이미 제안됨' : ''
    return { room, count, disabled }
  }),
)
async function load() {
  loading.value = true
  loadError.value = ''
  try {
    if (!session.member) await session.restore()
    if (session.member) {
      rooms.value = await tripsApi.proposalRooms(props.region.id)
      creating.value = !options.value.some((option) => !option.disabled)
    }
  } catch (e) {
    if (e.status !== 401 || session.member) loadError.value = e.message
  } finally {
    loading.value = false
  }
}
onMounted(load)
async function submit() {
  if (saving.value || (creating.value ? !title.value.trim() || !departure.value : !selected.value))
    return
  saving.value = true
  error.value = ''
  try {
    if (creating.value) {
      const room = await tripsApi.create({
        title: title.value.trim(),
        region: props.region.id,
        travelDate: departure.value,
        endDate: end.value,
      })
      createdId.value = room.id
      rooms.value.unshift(room)
      selected.value = options.value[0]
      creating.value = false
    }
    const result = await tripsApi.proposePlaces(selected.value.room, ids)
    sending.value =
      explore.value &&
      result.addedCount > 0 &&
      !window.matchMedia('(prefers-reduced-motion: reduce)').matches
    added.value = result.addedCount
    emit('submitted')
  } catch (e) {
    const created = !creating.value && selected.value?.room.id === createdId.value
    const message =
      !creating.value && e.status === 404
        ? '등록할 장소를 찾지 못했어요. 추천 목록을 새로 불러와 주세요.'
        : e.message
    error.value =
      (created ? '여행방은 만들었어요. ' : '') +
      (e.addedCount ? e.addedCount + '곳을 등록한 뒤 중단됐어요. ' : '') +
      message
  } finally {
    saving.value = false
  }
}
</script>

<template>
  <BaseModal
    :ticket="explore"
    :model-value="true"
    title="여행담에 제안하기"
    @update:model-value="$emit('close')"
  >
    <div :class="{ boarding: explore, sending }">
      <ProposalTicket
        v-if="explore && (added === null || sending)"
        :region="region.label"
        :places="places"
        :summary="summary"
        :sending="sending"
        @sent="sending = false"
      />
      <div v-if="sending" class="sending-label" role="status">여행방으로 티켓을 보내고 있어요…</div>
      <div v-else-if="added !== null" class="content" role="status">
        <div v-if="explore" class="delivered">
          <span aria-hidden="true">✈</span> {{ added ? '제안을 보냈어요' : '제안 확인' }}
        </div>
        <strong>{{ selected.room.title }}</strong>
        <p v-if="createdId === selected.room.id">새 여행방을 만들었어요.</p>
        <p v-if="added">투표 후보로 {{ added }}곳을 등록했어요.</p>
        <p v-else>이미 모든 장소가 투표판에 있어요.</p>
        <small v-if="added && added < ids.length"
          >기존 후보 {{ ids.length - added }}곳은 제외했어요.</small
        >
        <template v-if="explore">
          <p>이 여행방으로 이동할까요?</p>
          <div class="choices">
            <BaseButton variant="secondary" @click="emit('close')">계속 둘러보기</BaseButton>
            <RouterLink :to="'/trips/' + encodeURIComponent(selected.room.id)"
              >여행방으로 이동</RouterLink
            >
          </div>
        </template>
        <RouterLink v-else :to="'/trips/' + selected.room.id" target="_blank" rel="noopener">
          투표판 새 탭에서 보기 ↗
        </RouterLink>
      </div>
      <p v-else-if="loading" role="status">여행방을 불러오는 중이에요…</p>
      <div v-else-if="loadError" class="content">
        <p role="alert">{{ loadError }}</p>
        <BaseButton @click="load">다시 시도</BaseButton>
      </div>
      <div
        v-else-if="!session.member && ['explore', 'my-trip-detail'].includes(route.name)"
        class="guest"
      >
        <p>로그인하면 담아둔 일정으로 제안을 이어갈 수 있어요.</p>
        <RouterLink :to="loginTarget">로그인하고 제안하기</RouterLink>
      </div>
      <p v-else-if="!session.member">
        여행담에 제안하려면 <RouterLink to="/login" target="_blank">로그인</RouterLink> 후 다시 열어
        주세요.
      </p>
      <form v-else class="content" @submit.prevent="submit">
        <div v-if="route.name !== 'explore'" class="summary">
          <p v-if="summary">{{ summary }} · 총 {{ ids.length }}곳</p>
          <strong
            >{{ region.label }} ·
            {{ ids.length > 1 ? '선택한 장소 ' + ids.length + '곳' : places[0].name }}</strong
          >
          <p v-if="ids.length > 1">{{ places.map((p) => p.name).join(summary ? ' → ' : ' · ') }}</p>
        </div>
        <template v-if="!creating">
          <p>제안할 여행방을 선택해 주세요. 기존 후보는 제외돼요.</p>
        </template>
        <p v-else-if="!options.some((o) => !o.disabled)">
          {{ region.label }}에 제안할 수 있는 여행방이 없어요. 새 방을 만들고 선택한 장소를 제안해
          보세요.
        </p>
        <div v-if="!creating" class="rooms">
          <label
            v-for="option in options"
            :key="option.room.id"
            :class="{ disabled: option.disabled }"
          >
            <input
              v-model="selected"
              type="radio"
              name="room"
              :value="option"
              :disabled="saving || !!option.disabled"
            />
            <span
              >{{ option.room.title
              }}<small>{{ option.room.travelDate }} · {{ option.room.memberCount }}명</small></span
            >
            <b>{{ option.disabled || option.count + '곳 제안' }}</b>
          </label>
        </div>
        <BaseButton
          v-if="options.some((o) => !o.disabled)"
          variant="secondary"
          :disabled="saving"
          @click="toggleCreation"
          >{{ creating ? '기존 여행방 선택하기' : '+ 새 여행방 만들기' }}</BaseButton
        >
        <template v-if="creating">
          <label class="room-field"
            >여행방 이름
            <input v-model="title" maxlength="100" required :disabled="saving" />
          </label>
          <div class="dates">
            <label class="room-field"
              >출발일
              <input v-model="departure" type="date" required :disabled="saving" />
            </label>
            <label class="room-field"
              >종료일
              <input
                v-model="end"
                type="date"
                :min="departure"
                required
                :disabled="saving || !departure"
              />
            </label>
          </div>
        </template>
        <p v-if="error" role="alert">{{ error }}</p>
        <BaseButton
          class="modal-button"
          type="submit"
          :disabled="saving || (creating ? !title.trim() || !departure : !selected)"
        >
          {{
            saving
              ? '제안 중…'
              : creating
                ? '여행방 만들고 ' + ids.length + '곳 제안하기'
                : selected
                  ? selected.count + '곳 투표 후보로 제안하기'
                  : '여행방을 선택해 주세요'
          }}
        </BaseButton>
      </form>
    </div>
  </BaseModal>
</template>

<style scoped>
.content,
.rooms,
.room-field {
  display: grid;
  gap: 14px;
  overflow-wrap: anywhere;
}
.summary,
.rooms label,
.room-field input {
  border-radius: 12px;
  padding: 12px;
  border: 1px solid var(--color-border);
}
.summary,
.rooms label:has(:checked) {
  background: var(--color-secondary);
  color: var(--color-primary);
}
.summary p,
.rooms {
  max-height: 28vh;
  overflow: auto;
}
.summary p {
  max-height: 5rem;
  font-size: 0.88rem;
  margin-top: 6px;
}
.rooms {
  gap: 8px;
}
.rooms label {
  display: flex;
  align-items: center;
  gap: 10px;
  cursor: pointer;
}
.rooms label:has(:checked) {
  border-color: var(--color-primary);
}
.rooms label.disabled {
  opacity: 0.6;
  cursor: default;
}
.rooms input {
  accent-color: var(--color-primary);
}
small {
  display: block;
  color: #67677a;
}
b {
  margin-left: auto;
  flex: none;
  font-size: 0.85rem;
}
.room-field {
  gap: 6px;
  font-size: 0.9rem;
}
.room-field input {
  min-width: 0;
}
.dates {
  display: grid;
  grid-template-columns: repeat(auto-fit, minmax(150px, 1fr));
  gap: 10px;
}
.dates label {
  min-width: 0;
}
a {
  color: var(--color-primary);
  font-weight: 700;
}
.modal-button {
  width: 100%;
}

.boarding {
  background: var(--paper);
  color: var(--color-primary);
  word-break: keep-all;
  overflow-wrap: anywhere;
  font-size: 0.92rem;
  line-height: 1.5;
}
.boarding > :is(.content, .guest, p) {
  padding: 18px clamp(16px, 5vw, 26px) 24px;
}
.boarding .room-field input,
.boarding .rooms label {
  background: white;
  color: inherit;
  border-radius: 9px;
}
.boarding .rooms label:has(:checked) {
  background: var(--sky);
}
.boarding .rooms span {
  min-width: 0;
  font-weight: 700;
}
.boarding small {
  font-weight: 400;
  color: var(--ink-muted);
}
.boarding .secondary {
  background: none;
  border: 1px solid var(--color-border);
}
.boarding form > .secondary {
  justify-self: center;
  min-height: 30px;
  border: 0;
  text-decoration: underline;
  text-underline-offset: 4px;
}
.boarding .modal-button,
.boarding a {
  display: grid;
  place-items: center;
  min-height: 46px;
  font-size: 1rem;
  font-weight: 700;
  border-radius: 10px;
  background: var(--color-primary);
  color: white;
  text-decoration: none;
}
.guest a {
  margin-top: 16px;
}
.guest,
.boarding [role='status'] {
  text-align: center;
}
.boarding [role='alert'] {
  color: #962d35;
}
.boarding.sending {
  background: transparent;
  overflow: hidden;
}
.sending-label {
  color: white;
  padding: 4px 0 16px;
}
.boarding > .content[role='status'] {
  padding-top: 0;
  gap: 10px;
}
.delivered {
  margin: 0 clamp(-26px, -5vw, -16px) 12px;
  background: var(--color-primary);
  color: white;
  font-size: 1.15rem;
  font-weight: 700;
  padding: 24px;
}
.delivered span {
  margin-right: 6px;
}
.boarding [role='status'] strong {
  font-size: 1.3rem;
}
.choices {
  display: grid;
  grid-template-columns: 1fr 1fr;
  gap: 8px;
  margin-top: 12px;
}
.choices .button,
.choices a {
  padding: 6px;
  font-size: 0.92rem;
}
</style>
