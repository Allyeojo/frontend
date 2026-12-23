<template>
  <section class="chat-page" :class="{ compact }" :aria-labelledby="compact ? undefined : titleId">
    <header v-if="!compact">
      <h1 :id="titleId">AI 여행 도우미</h1>
      <p>여행지를 추천받고, 궁금한 장소의 주소나 현재 날씨를 이어서 물어보세요.</p>
    </header>
    <div class="chat-panel">
      <div ref="log" class="messages" role="log" aria-label="여행 대화" aria-live="polite">
        <div v-if="!messages.length && !attempt" class="starter">
          <p>어디로 떠나고 싶으세요?</p>
          <BaseButton
            v-for="example in examples"
            :key="example"
            variant="secondary"
            @click="fill(example)"
          >
            {{ example }}
          </BaseButton>
        </div>
        <article v-for="(turn, index) in messages" :key="index" :class="turn.role" class="message">
          <strong>{{ turn.role === 'user' ? '나' : 'AI 여행 도우미' }}</strong>
          <p>{{ turn.text }}</p>
        </article>
        <article v-if="attempt" class="message user">
          <strong>나</strong>
          <p>{{ attempt }}</p>
        </article>
        <p v-if="pending" role="status" class="feedback">답변을 준비하고 있어요…</p>
        <p v-if="error" role="alert" class="feedback error">{{ error }}</p>
      </div>
      <form class="composer" @submit.prevent="send">
        
        <div class="compose-row">
          <input
            :id="questionId"
            ref="questionField"
            type="text"
            v-model="question"
            maxlength="600"
            :disabled="pending"
            placeholder="예: 부산에서 가볼 만한 관광지를 추천해 줘"
            @keydown.enter="enter"
          />
          <BaseButton type="submit" :disabled="pending || !question.trim()">전송</BaseButton>
        </div>
      </form>
    </div>
  </section>
</template>

<script setup>
import { nextTick, onBeforeUnmount, ref, useId, watch } from 'vue'
import BaseButton from '@/components/common/BaseButton.vue'
import { travelApi } from '@/services/travelApi.js'

defineProps({ compact: Boolean })
const titleId = useId()
const questionId = useId()

const examples = [
  '부산에서 가볼 만한 관광지를 추천해 줘',
  '서울의 실내 문화시설과 현재 날씨를 알려줘',
]
const messages = ref([])
const question = ref('')
const attempt = ref('')
const pending = ref(false)
const error = ref('')
const questionField = ref(null)
const log = ref(null)
let request

function fill(example) {
  question.value = example
  questionField.value?.focus()
}

function enter(event) {
  if (event.isComposing || event.keyCode === 229) return
  event.preventDefault()
  if (!event.shiftKey) send()
}

async function send() {
  const text = question.value.trim()
  if (pending.value || !text || text.length > 600) return
  const controller = new AbortController()
  request = controller
  question.value = ''
  attempt.value = text
  error.value = ''
  pending.value = true
  try {
    const response = await travelApi.chat(text, messages.value.slice(-6), controller.signal)
    if (controller.signal.aborted) return
    if (typeof response?.answer !== 'string' || !response.answer.trim()) {
      throw new Error('AI 응답이 비어 있어요. 다시 시도해 주세요.')
    }
    messages.value.push({ role: 'user', text }, { role: 'assistant', text: response.answer })
    attempt.value = ''
  } catch (failure) {
    if (controller.signal.aborted) return
    question.value = text
    error.value = failure.status
      ? failure.message
      : failure instanceof TypeError
        ? '네트워크에 연결하지 못했어요. 연결을 확인하고 다시 전송해 주세요.'
        : failure.message
  } finally {
    if (!controller.signal.aborted) {
      pending.value = false
      await nextTick()
      questionField.value?.focus({ preventScroll: true })
    }
  }
}

watch([() => messages.value.length, attempt, pending, error], async () => {
  await nextTick()
  if (log.value) log.value.scrollTop = log.value.scrollHeight
})
onBeforeUnmount(() => request?.abort())
</script>

<style scoped>
.chat-page {
  max-width: 56rem;
  /* margin: 0 auto; */
  /* padding: 2rem 1rem; */
}
header {
  margin-bottom: 1rem;
}
.chat-page.compact {
  display: flex;
  flex: 1;
  min-height: 0;
  width: 100%;
  padding: 0;
}
.compact .chat-panel {
  display: flex;
  flex: 1;
  flex-direction: column;
  min-width: 0;
  border: 0;
  border-radius: 0;
}
.compact .messages {
  flex: 1;
  min-height: 0;
  max-height: none;
}
.chat-panel {
  background: var(--color-background);
  border: 1px solid var(--color-border);
  border-radius: var(--radius-card);
  overflow: hidden;
}
.messages {
  display: flex;
  flex-direction: column;
  align-items: flex-start;
  gap: 1rem;
  padding: 1rem;
  min-height: 15rem;
  max-height: min(55vh, 28rem);
  overflow-y: auto;
}
.starter {
  display: grid;
  gap: 0.5rem;
  justify-items: start;
}
.messages > * {
  flex-shrink: 0;
}
.message {
  max-width: 87%;
  min-width: 0;
  padding: 0.7rem 1rem;
  border-radius: var(--radius-control);
  background: var(--color-secondary);
  overflow-wrap: anywhere;
}
.message.user {
  align-self: flex-end;
  background: var(--color-primary);
  color: var(--color-on-brand);
}
.message p {
  margin: 0.2rem 0 0;
  white-space: pre-wrap;
}
.feedback {
  margin: 0;
}
.error {
  color: #a32535;
}
.composer {
  flex: none;
  border-top: 1px solid var(--color-border);
  padding: 1rem;
}
.compose-row {
  display: flex;
  align-items: center;
  gap: 0.65rem;
}
.compose-row input {
  flex: 1;
  min-width: 0;
  padding: 0.5rem;
  border: 1px solid var(--color-border-hover);
  border-radius: var(--radius-control);
  font: inherit;
  font-size: max(1rem, 16px);
  line-height: 24px;
}
</style>
