<template>
  <div
    class="floating-chat"
    :class="{ exploring: route.name === 'explore' }"
    @keydown.esc="closeChat"
  >
    <button
      ref="launcher"
      class="launcher"
      type="button"
      aria-label="AI 도우미"
      :aria-expanded="open"
      :aria-controls="panelId"
      @focus="labelDismissed = false"
      @pointerenter="labelDismissed = false"
      @click="toggleChat"
    >
      <img
        :src="robotIcon"
        class="launcher-icon"
        alt=""
        width="256"
        height="256"
        draggable="false"
      />
      <span v-show="!open && !labelDismissed" class="launcher-label" aria-hidden="true">
        AI 도우미
      </span>
    </button>
    <section v-show="open" :id="panelId" class="panel" role="dialog" :aria-labelledby="titleId">
      <header class="panel-header">
        <h2 ref="title" :id="titleId" tabindex="-1">
          <img :src="robotIcon" alt="" width="24" height="24" />
          AI 여행 도우미
        </h2>
        <button type="button" class="close" aria-label="AI 도우미 닫기" @click="closeChat">
          ×
        </button>
      </header>
      <TravelChatView v-if="account.member" :key="account.member.id" compact />
      <div v-else class="sign-in">
        <p>로그인하면 여행지를 추천받고 주소나 날씨를 물어볼 수 있어요.</p>
        <RouterLink
          v-if="route.path !== '/account'"
          class="sign-in-link"
          :to="loginRoute"
          @click="closeChat"
        >
          로그인
        </RouterLink>
      </div>
    </section>
  </div>
</template>

<script setup>
import { computed, defineAsyncComponent, nextTick, ref, useId } from 'vue'
import { useRoute } from 'vue-router'
import robotIcon from '@/assets/ai-travel-robot.webp'
import { useRoomSession } from '@/stores/roomSession'

const TravelChatView = defineAsyncComponent(() => import('@/pages/chat/TravelChatView.vue'))
const account = useRoomSession()
const route = useRoute()
const open = ref(false)
const labelDismissed = ref(false)
const launcher = ref(null)
const title = ref(null)
const panelId = useId()
const titleId = useId()
const loginRoute = computed(() => ({ path: '/login', query: { next: route.fullPath } }))

function closeChat() {
  if (!open.value) {
    labelDismissed.value = true
    return
  }
  open.value = false
  launcher.value?.focus({ preventScroll: true })
}

async function toggleChat() {
  if (open.value) {
    closeChat()
    return
  }
  open.value = true
  await nextTick()
  title.value?.focus({ preventScroll: true })
}
</script>

<style scoped>
.floating-chat {
  --edge: clamp(0.75rem, 3vw, 1.5rem);
  --launcher-size: clamp(4.25rem, 6vw, 4.75rem);
  --panel-gap: 0.65rem;
  position: fixed;
  z-index: 30;
  inset-inline-end: var(--edge);
  bottom: calc(var(--offset, var(--edge)) + env(safe-area-inset-bottom));
}
.floating-chat.exploring {
  --offset: 44px;
}
@media (max-width: 720px) {
  @supports (bottom: anchor(bottom)) {
    .exploring:has(.launcher[aria-expanded='false']) {
      position-anchor: --explore-map;
      bottom: calc(anchor(bottom) + 40px);
    }
  }
  .floating-chat.exploring {
    --launcher-size: 48px;
    --offset: 40px;
  }
}
.launcher {
  position: relative;
  display: grid;
  place-items: center;
  width: var(--launcher-size);
  height: var(--launcher-size);
  padding: 0;
  border: 0;
  border-radius: 50%;
  background: transparent;
  cursor: pointer;
}
.launcher-icon {
  display: block;
  width: 100%;
  height: 100%;
  object-fit: contain;
  filter: drop-shadow(0 0 1px rgb(255 255 255 / 95%)) drop-shadow(0 5px 6px rgb(23 50 91 / 43%));
}
.launcher-label {
  position: absolute;
  inset-inline-end: 100%;
  top: 50%;
  translate: 0 -50%;
  visibility: hidden;
  padding: 0.45rem 0.75rem;
  border: 1px solid var(--color-border);
  border-radius: var(--radius-pill);
  background: var(--color-primary);
  color: var(--color-on-brand);
  font-size: 0.82rem;
  font-weight: 700;
  line-height: 1.25;
  white-space: nowrap;
  box-shadow: var(--rest);
}
.launcher:focus-visible {
  outline: 2px solid var(--color-primary);
  outline-offset: 3px;
  box-shadow: 0 0 0 3px var(--color-background);
}
.launcher:focus-visible .launcher-label {
  visibility: visible;
}
@media (hover: hover) {
  .launcher:hover .launcher-label {
    visibility: visible;
  }
}
@media (hover: hover) and (prefers-reduced-motion: no-preference) {
  .launcher-icon {
    transition: transform 160ms ease;
  }
  .launcher:hover .launcher-icon {
    transform: translateY(-3px) scale(1.06);
  }
}
.panel {
  position: absolute;
  display: flex;
  flex-direction: column;
  inset-inline-end: 0;
  bottom: calc(100% + var(--panel-gap));
  width: min(25rem, calc(100vw - 2 * var(--edge)));
  height: 32.5rem;
  max-height: calc(
    100dvh - var(--edge) - var(--offset, var(--edge)) - env(safe-area-inset-bottom) -
      var(--launcher-size) - var(--panel-gap)
  );
  overflow: hidden;
  border: 1px solid var(--color-border);
  border-radius: var(--radius-card);
  background: var(--color-background);
  box-shadow: 0 16px 48px rgb(23 50 91 / 22%);
}
.panel-header {
  display: flex;
  flex: none;
  align-items: center;
  justify-content: space-between;
  gap: 0.75rem;
  padding: 0.6rem 0.75rem 0.6rem 1rem;
  border-bottom: 1px solid var(--color-border);
}
.panel-header h2 {
  display: flex;
  align-items: center;
  gap: 0.45rem;
  color: var(--color-heading);
  font-size: 1.12rem;
  font-weight: 750;
}
.close {
  width: 2.5rem;
  height: 2.5rem;
  border: 0;
  border-radius: var(--radius-pill);
  background: var(--color-background);
  color: var(--color-heading);
  font-size: 1.35rem;
  cursor: pointer;
}
.sign-in {
  display: grid;
  justify-items: start;
  gap: 0.75rem;
  padding: 1rem;
  overflow: auto;
}
.sign-in-link {
  padding: 0.45rem 0.9rem;
  border-radius: var(--radius-control);
  background: var(--color-primary);
  color: var(--color-on-brand);
  font-weight: 650;
}
</style>
