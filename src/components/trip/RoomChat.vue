<template>
  <div class="room-chat" :class="{ compact, 'schedule-chat': compact && context === 'schedule' }">
    <header>
      <h2>방 채팅</h2>
      <!-- <button type="button" class="chat-close" @click="$emit('close')">방 채팅 닫기</button> -->
    </header>
    <div
      ref="history"
      class="history"
      :class="{ 'history-empty': !messages.length }"
      role="log"
      aria-label="여행방 메시지"
      aria-live="polite"
    >
      <button v-if="hasOlder" type="button" class="older" :disabled="loading" @click="load(true)">
        이전 메시지 보기
      </button>
      <p v-if="!loaded && loading" role="status">메시지를 불러오는 중이에요…</p>
      <div v-else-if="loaded && !messages.length" class="empty">
        <p>
          {{
            context === 'schedule'
              ? '시간표와 동선을 함께 조정해 보세요.'
              : compact
                ? '어디부터 갈지 함께 이야기해 보세요.'
                : '여행방에 첫 메시지를 남겨 보세요.'
          }}
        </p>
      </div>
      <template v-for="row in chatRows" :key="row.key">
        <div v-if="row.type === 'date'" class="date-divider">
          <span>{{ row.label }}</span>
        </div>
        <article v-else class="message" :class="{ mine: row.mine, grouped: row.grouped }">
          <div v-if="row.showProfile" class="profile">
            <span class="avatar" aria-hidden="true">{{ senderInitial(row.message.sender) }}</span>
            <strong>{{ row.message.sender }}</strong>
          </div>
          <div class="message-line">
            <p :class="{ tail: row.showTail }">{{ row.message.body }}</p>
            <time :datetime="row.message.sentAt">{{ row.time }}</time>
          </div>
        </article>
      </template>
    </div>
    <div v-if="loadError" class="feedback" role="alert">
      {{ loadError }} <button type="button" @click="load()">다시 시도</button>
    </div>
    <form class="composer" @submit.prevent="send">
      <label for="room-message">메시지</label>
      <textarea
        id="room-message"
        ref="messageInput"
        v-model="draft"
        :rows="compact ? 1 : 2"
        maxlength="1000"
        :placeholder="compact ? '메시지 입력…' : '여행 계획을 함께 이야기해 보세요'"
        :disabled="sending"
        @keydown.enter="enter"
      />
      <BaseButton
        class="send-button"
        type="submit"
        :disabled="sending || !draft.trim()"
        :aria-busy="sending"
      >
        <span>{{ sending ? '전송 중…' : '보내기' }}</span>
      </BaseButton>
      <p v-if="sendError" role="alert">{{ sendError }}</p>
    </form>
  </div>
</template>

<script setup>
import { computed, nextTick, onBeforeUnmount, onMounted, ref, watch } from 'vue'
import BaseButton from '@/components/common/BaseButton.vue'
import { tripsApi } from '@/api/trips'

const props = defineProps({
  room: { type: Object, required: true },
  visible: { type: Boolean, default: true },
  compact: { type: Boolean, default: false },
  context: { type: String, default: 'adoption' },
})

const pageSize = 50
const time = new Intl.DateTimeFormat('ko-KR', {
  hour: '2-digit',
  minute: '2-digit',
  hour12: true,
})
const date = new Intl.DateTimeFormat('ko-KR', {
  year: 'numeric',
  month: 'long',
  day: 'numeric',
  weekday: 'long',
})
const messages = ref([])
const history = ref(null)
const messageInput = ref(null)
const draft = ref('')
const loading = ref(false)
const loaded = ref(false)
const hasOlder = ref(false)
const sending = ref(false)
const loadError = ref('')
const sendError = ref('')
const controller = new AbortController()
let timer
let attempt

function dateKey(value) {
  return [value.getFullYear(), value.getMonth() + 1, value.getDate()].join('-')
}

function minuteKey(value) {
  return dateKey(value) + '-' + value.getHours() + '-' + value.getMinutes()
}

const chatRows = computed(() => {
  const rows = []
  let currentDate = ''
  let previous = null
  for (const message of messages.value) {
    const sentAt = new Date(message.sentAt)
    const day = dateKey(sentAt)
    if (day !== currentDate) {
      rows.push({ type: 'date', key: 'date-' + day, label: date.format(sentAt) })
      currentDate = day
    }
    const mine = message.senderId === props.room.userId
    const grouped =
      previous?.senderId === message.senderId &&
      previous?.day === day &&
      previous?.minute === minuteKey(sentAt)
    rows.push({
      type: 'message',
      key: 'message-' + message.id,
      message,
      mine,
      grouped,
      showProfile: !mine && !grouped,
      showTail: !grouped,
      time: time.format(sentAt),
    })
    previous = { senderId: message.senderId, day, minute: minuteKey(sentAt) }
  }
  return rows
})

function senderInitial(sender) {
  return Array.from(sender?.trim() || '?')[0]
}

function scrollToEnd(behavior = 'auto') {
  const list = history.value
  if (!list) return
  if (typeof list.scrollTo === 'function') list.scrollTo({ top: list.scrollHeight, behavior })
  else list.scrollTop = list.scrollHeight
}

async function restoreComposerFocus() {
  await nextTick()
  messageInput.value?.focus({ preventScroll: true })
}

async function load(older = false, follow = false) {
  if (loading.value) return
  const first = messages.value[0]?.id
  const last = messages.value.at(-1)?.id
  const cursor = older ? { before: first } : last ? { after: last } : undefined
  loading.value = true
  try {
    const rows = await tripsApi.messages(props.room.id, cursor, controller.signal)
    if (controller.signal.aborted) return
    const list = history.value
    const height = list.scrollHeight
    const top = list.scrollTop
    const nearEnd = height - top - list.clientHeight < 48
    if (older) messages.value = [...rows, ...messages.value]
    else messages.value.push(...rows)
    if (older || !last) hasOlder.value = rows.length === pageSize
    loaded.value = true
    loadError.value = ''
    await nextTick()
    if (older) list.scrollTop = top + list.scrollHeight - height
    else if (nearEnd || follow) {
      await nextTick()
      scrollToEnd('smooth')
    }
  } catch (failure) {
    if (!controller.signal.aborted) loadError.value = failure.message
  } finally {
    loading.value = false
  }
}

function enter(event) {
  if (
    event.shiftKey ||
    event.isComposing ||
    event.nativeEvent?.isComposing ||
    event.keyCode === 229
  )
    return
  event.preventDefault()
  void send()
}

async function send() {
  const body = draft.value.trim()
  if (!body || sending.value) return
  if (attempt?.body !== body) attempt = { body, token: crypto.randomUUID() }
  sending.value = true
  sendError.value = ''
  let completed = false
  try {
    await tripsApi.sendMessage(props.room.id, attempt, controller.signal)
    if (controller.signal.aborted) return
    attempt = null
    draft.value = ''
    await load(false, true)
    completed = true
  } catch (failure) {
    if (!controller.signal.aborted) sendError.value = failure.message
  } finally {
    sending.value = false
    if (completed) await restoreComposerFocus()
  }
}

function sync() {
  if (props.visible && !document.hidden) load()
}
watch(
  () => props.visible,
  async (visible) => {
    if (!visible) return
    await nextTick()
    if (history.value) scrollToEnd()
    sync()
  },
)

onMounted(() => {
  sync()
  window.addEventListener('focus', sync)
  timer = setInterval(sync, 3000)
})
onBeforeUnmount(() => {
  clearInterval(timer)
  window.removeEventListener('focus', sync)
  controller.abort()
})
</script>

<style scoped>
.room-chat header {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 0.65rem;
}
.chat-close {
  padding: 0.4rem 0.65rem;
  color: var(--color-primary);
  background: var(--color-background);
  border: 1px solid var(--color-border);
  border-radius: var(--radius-control);
}
.room-chat {
  display: grid;
  grid-template-columns: minmax(0, 1fr);
  border: 1px solid var(--color-border);
  border-radius: var(--radius-card);
  background: var(--color-background);
  box-shadow: var(--rest);
  overflow: hidden;
}
header {
  display: flex;
  align-items: center;
  justify-content: space-between;
  flex-wrap: wrap;
  gap: 0.55rem;
  padding: 0.8rem 1rem;
  border-bottom: 1px solid var(--color-border);
}
header h2 {
  font-size: 1.2rem;
}
.history {
  display: flex;
  flex-direction: column;
  align-items: flex-start;
  gap: 0.75rem;
  height: clamp(12rem, min(51dvh, 100dvh - 19rem), 36rem);
  overflow-y: auto;
  overflow-anchor: none;
  background: var(--cloud);
  padding: 1rem;
}
.empty,
.older,
.date-divider {
  align-self: center;
}
.empty {
  margin-block: auto;
  color: var(--ink-muted);
}
.older,
.feedback button {
  border: 1px solid var(--color-border);
  border-radius: var(--radius-pill);
  background: var(--color-background);
  color: var(--color-primary);
  padding: 0.35rem 0.65rem;
}
.date-divider {
  display: flex;
  align-items: center;
  justify-content: center;
  width: 100%;
  margin: 0.35rem 0;
}
.date-divider span {
  padding: 0.28rem 0.65rem;
  border-radius: var(--radius-pill);
  background: color-mix(in srgb, var(--sky) 72%, var(--color-background));
  color: var(--ink-muted);
  font-size: 0.72rem;
  font-weight: 650;
}
.message {
  display: grid;
  gap: 0.28rem;
  min-width: 0;
  max-width: 85%;
}
.message.mine {
  align-self: flex-end;
}
.message.grouped {
  margin-top: -0.42rem;
}
.profile {
  display: flex;
  align-items: center;
  gap: 0.42rem;
  padding-left: 0.15rem;
  font-size: 0.76rem;
  color: var(--ink-muted);
}
.avatar {
  display: grid;
  place-items: center;
  width: 1.55rem;
  height: 1.55rem;
  border: 1px solid var(--color-border);
  border-radius: 50%;
  background: var(--sky);
  color: var(--color-primary);
  font-size: 0.72rem;
  font-weight: 750;
}
.message-line {
  display: flex;
  align-items: flex-end;
  gap: 0.38rem;
  min-width: 0;
}
.message-line p {
  position: relative;
  margin: 0;
  padding: 0.55rem 0.75rem;
  border-radius: 16px;
  background: var(--color-background);
  border: 1px solid var(--color-border);
  overflow-wrap: anywhere;
  white-space: pre-wrap;
}
.message-line time {
  flex: 0 0 auto;
  padding-bottom: 0.12rem;
  color: var(--ink-muted);
  font-family: ui-monospace, SFMono-Regular, Menlo, Consolas, monospace;
  font-size: 0.62rem;
  line-height: 1.2;
  white-space: nowrap;
}
.mine .message-line {
  flex-direction: row-reverse;
}
.mine .message-line p {
  background: var(--color-primary);
  border-color: var(--color-primary);
  color: var(--color-on-brand);
}
.message-line p.tail {
  border-top-left-radius: 5px;
}
.mine .message-line p.tail {
  border-top-left-radius: 16px;
  border-top-right-radius: 5px;
}
.message-line p.tail::before {
  content: '';
  position: absolute;
  left: -5px;
  top: 0;
  width: 9px;
  height: 9px;
  background: var(--color-background);
  border-left: 1px solid var(--color-border);
  border-bottom: 1px solid var(--color-border);
  border-bottom-left-radius: 5px;
  transform: skewY(-35deg);
}
.mine .message-line p.tail::before {
  left: auto;
  right: -5px;
  background: var(--color-primary);
  border: 0;
  border-bottom-right-radius: 5px;
  transform: skewY(35deg);
}
.feedback {
  padding: 0.5rem 1rem;
}
.composer {
  display: grid;
  grid-template-columns: minmax(0, 1fr) auto;
  gap: 0.4rem 0.6rem;
  align-items: end;
  padding: 0.75rem 1rem 1rem;
  border-top: 1px solid var(--color-border);
}
.composer :is(label, p) {
  grid-column: 1 / -1;
}
.composer label {
  font-size: 0.85rem;
  font-weight: 650;
}
.composer textarea {
  min-width: 0;
  resize: vertical;
  padding: 0.45rem 0.6rem;
  border: 1px solid var(--color-border-hover);
  border-radius: var(--radius-control);
  font-size: max(1rem, 16px);
}
.composer p,
.feedback {
  color: #9c2638;
}

.room-chat.compact {
  display: flex;
  flex-direction: column;
  min-height: min(90vh, max(280px, calc(100dvh - 220px)));
  max-height: min(480px, max(280px, calc(100dvh - 220px)));
  border-radius: 15px;
  box-shadow: var(--rest);
  overflow: hidden;
}
.compact > :is(header, .composer, .feedback) {
  flex: 0 0 auto;
}
.compact header {
  padding: 11px 13px;
}
.compact header h2 {
  font-size: 1.02rem;
  font-weight: 750;
}
.compact .history {
  flex: 1 1 auto;
  height: auto;
  min-height: 0;
  max-height: none;
  overflow-y: auto;
  overscroll-behavior: contain;
  scrollbar-gutter: stable;
  padding: 12px;
  gap: 10px;
  background: var(--cloud);
}
.compact .history > * {
  flex: 0 0 auto;
}
.compact .history.history-empty {
  background: var(--color-background);
  padding: 12px 13px;
}
.compact .empty {
  margin-block: auto;
  align-self: stretch;
  text-align: center;
  font-size: 0.8rem;
  color: var(--ink-muted);
}
.compact .composer {
  padding: 10px 12px;
  align-items: flex-end;
  gap: 6px;
}
.compact .composer label {
  position: absolute;
  width: 1px;
  height: 1px;
  padding: 0;
  margin: 0;
  overflow: hidden;
  clip-path: inset(50%);
  white-space: nowrap;
}
.compact .composer textarea {
  min-height: 38px;
  max-height: 88px;
  padding: 8px 9px;
  line-height: 1.35;
  font-size: 0.88rem;
  field-sizing: content;
  resize: none;
  overflow-y: auto;
  border-radius: 9px;
  border-color: var(--color-border);
  background: var(--cloud);
}
.compact .composer textarea:focus {
  background: var(--color-background);
}
.compact .composer .send-button {
  width: 76px;
  min-width: 76px;
  height: 38px;
  min-height: 38px;
  border-radius: 9px;
  padding: 0;
  font-size: 0.76rem;
  white-space: nowrap;
}
.compact .composer .send-button span {
  display: block;
  width: 100%;
  text-align: center;
  white-space: nowrap;
}
.compact .composer .send-button:disabled {
  opacity: 1;
  background: var(--color-primary);
  color: var(--color-on-brand);
  cursor: default;
}
.compact .composer p,
.compact .feedback {
  font-size: 0.78rem;
}

@media (max-width: 899px) {
  .room-chat.compact {
    min-height: min(340px, max(250px, calc(100dvh - 180px)));
    max-height: min(440px, max(250px, calc(100dvh - 180px)));
  }
}
</style>
