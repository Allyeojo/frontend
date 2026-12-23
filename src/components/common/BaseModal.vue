<template>
  <Teleport to="body">
    <dialog
      ref="dialog"
      :class="{ checkin: checkIn, sheet, ticket, wide }"
      :aria-labelledby="titleId"
      @cancel.prevent="close"
      @close="onClose"
      @click.self="backdrop"
      @keydown.tab="wrapFocus"
    >
      <header>
        <h2 :id="titleId">
          <small v-if="checkIn" aria-hidden="true">✈　BOARDING PASS</small>{{ title }}
        </h2>
        <BaseButton
          v-if="closable"
          class="close-button"
          aria-label="닫기"
          variant="secondary"
          @click="close"
          >×</BaseButton
        >
      </header>
      <slot />
    </dialog>
  </Teleport>
</template>

<script setup>
import { useId, useTemplateRef, watchPostEffect } from 'vue'
import BaseButton from './BaseButton.vue'

const props = defineProps({
  title: { type: String, required: true },
  checkIn: Boolean,
  sheet: Boolean,
  ticket: Boolean,
  closable: { type: Boolean, default: true },
  wide: Boolean,
})
function backdrop(event) {
  if (!props.closable || (!props.checkIn && !props.sheet)) return
  const { left, right, top, bottom } = event.currentTarget.getBoundingClientRect()
  if (
    event.clientX < left ||
    event.clientX > right ||
    event.clientY < top ||
    event.clientY > bottom
  )
    close()
}
function close() {
  if (props.closable) open.value = false
}
const open = defineModel({ type: Boolean, required: true })
const dialog = useTemplateRef('dialog')
const titleId = useId()

function wrapFocus(event) {
  if (!props.checkIn && !props.sheet) return
  const fields = dialog.value.querySelectorAll('button:enabled, input:enabled, select:enabled')
  const first = fields[0]
  const last = fields[fields.length - 1]
  if (event.shiftKey && event.target === first) {
    event.preventDefault()
    last.focus()
  } else if (!event.shiftKey && event.target === last && last.tagName === 'BUTTON') {
    event.preventDefault()
    first.focus()
  }
}

watchPostEffect(() => {
  const element = dialog.value
  if (!element) return
  if (open.value && !element.open) element.showModal()
  else if (!open.value && element.open) element.close()
})

function onClose() {
  if (!dialog.value?.open) open.value = false
}
</script>

<style scoped>
dialog {
  margin: auto;
  width: min(30rem, calc(100% - 2rem));
  max-height: calc(100dvh - 2rem);
  overflow: auto;
  padding: var(--space-6);
  border: 1px solid var(--color-border);
  border-radius: var(--radius-card);
  background: var(--color-background);
  color: var(--color-text);
}
dialog::backdrop {
  background: rgb(0 0 0 / 48%);
}
header {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: var(--space-3);
  margin-bottom: var(--space-4);
}
h2 {
  font-size: 1.25rem;
  font-weight: 700;
}

.close-button {
  border: 0;
}

.ticket {
  padding: 0;
  width: min(31rem, calc(100% - 1.5rem));
  background: transparent;
  border: 0;
  border-radius: 18px;
  color: var(--color-primary);
  scrollbar-width: thin;
}
.ticket::backdrop {
  background: rgb(10 26 49 / 65%);
  backdrop-filter: blur(5px);
}
.ticket header {
  margin: 0;
}
.ticket h2 {
  position: absolute;
  clip-path: inset(50%);
  width: 1px;
  height: 1px;
  overflow: hidden;
}
.ticket .close-button {
  position: absolute;
  z-index: 5;
  right: 10px;
  top: 10px;
  min-height: 34px;
  width: 34px;
  padding: 0;
  background: #ffffff24;
  color: white;
  border-radius: 50%;
  font-size: 21px;
}
.ticket .close-button:hover {
  background: #ffffff45;
}
.checkin {
  width: min(32rem, calc(100% - 1.5rem));
  background: var(--paper);
  padding: 0 clamp(1rem, 4vw, 1.6rem) 1rem;
  box-shadow: var(--lift);
}
.checkin::backdrop {
  background: color-mix(in srgb, var(--color-primary) 32%, transparent);
  backdrop-filter: blur(4px);
}
.checkin header {
  padding-block: var(--space-4);
  border-bottom: 1px dashed var(--color-border-hover);
  color: var(--color-primary);
}
.checkin small {
  display: block;
  font: 700 0.72rem var(--flight-type);
  letter-spacing: 0.13em;
  color: var(--stamp-green);
  margin-bottom: 0.25rem;
}
.checkin .close-button {
  background: var(--sky);
  border-radius: 50%;
  width: 2.5rem;
  padding: 0;
  font-size: 1.5rem;
  line-height: 1;
}
@media (prefers-reduced-motion: no-preference) {
  .checkin[open] {
    animation: check-in 0.2s ease-out;
  }
  @keyframes check-in {
    from {
      opacity: 0;
      transform: translateY(0.5rem);
    }
  }
}
.sheet {
  margin: auto auto 0;
  width: min(100%, 36rem);
  border-radius: 26px 26px 0 0;
  padding: 14px clamp(18px, 5vw, 30px) calc(22px + env(safe-area-inset-bottom));
}
.wide {
  width: min(42rem, calc(100% - 2rem));
}
.sheet::before {
  content: '';
  display: block;
  margin: 0 auto 16px;
  width: 42px;
  height: 4px;
  border-radius: 4px;
  background: var(--color-border);
}
@media (prefers-reduced-motion: no-preference) {
  .sheet[open] {
    animation: slide-up 0.32s cubic-bezier(0.2, 0.8, 0.25, 1);
  }
}
@keyframes slide-up {
  from {
    transform: translateY(100%);
  }
}
</style>
