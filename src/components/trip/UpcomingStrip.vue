<script setup>
import { computed, ref, watch } from 'vue'
import { roomRegionName } from '@/config/places'

const props = defineProps({
  items: { type: Array, required: true },
  reduced: Boolean,
})
defineEmits(['reveal'])
const index = ref(0)
const current = computed(() => props.items[index.value] ?? props.items[0])
const rotating = computed(() => !props.reduced && props.items.length > 1)
watch([() => props.items, () => props.reduced], () => {
  index.value = 0
})
const hovered = ref(false)
const focused = ref(false)
watch(
  [rotating, hovered, focused, () => props.items],
  ([enabled, over, focus], _, cleanup) => {
    if (!enabled || over || focus) return
    const timer = setInterval(() => {
      index.value = (index.value + 1) % props.items.length
    }, 3000)
    cleanup(() => clearInterval(timer))
  },
  { immediate: true },
)
</script>

<template>
  <button
    type="button"
    class="upcoming-strip"
    :aria-label="
      '다가오는 여행, ' +
      current.room.title +
      ', ' +
      roomRegionName(current.room) +
      ', ' +
      current.room.travelDate +
      ' 여행방 카드 보기'
    "
    @mouseenter="hovered = true"
    @mouseleave="hovered = false"
    @focusin="focused = true"
    @focusout="focused = false"
    @click="$emit('reveal', current.room.id)"
  >
    <Transition name="fade" :css="!reduced">
      <span class="entry" :key="current.room.id">
        <span class="countdown">
          <i aria-hidden="true"></i>{{ current.remaining ? 'D-' + current.remaining : 'D-Day' }}
        </span>
        <span class="description">
          <strong>{{ current.room.title }}</strong>
          <span>{{ roomRegionName(current.room) }} · {{ current.room.travelDate }}</span>
        </span>
      </span>
    </Transition>
    <span class="view">보기 →</span>
  </button>
</template>

<style scoped>
button.upcoming-strip {
  position: relative;
  display: flex;
  align-items: center;
  gap: 14px;
  width: 100%;
  height: 44px;
  overflow: hidden;
  margin-bottom: 16px;
  padding: 0 16px;
  background: var(--color-secondary);
  color: var(--color-primary);
  border-radius: var(--radius-pill);
  cursor: pointer;
  white-space: nowrap;
  font-size: 14px;
}
.countdown,
.entry,
.description {
  display: flex;
  align-items: center;
  gap: 6px;
}
.countdown {
  padding: 3px 10px;
  font-size: 12px;
  font-weight: 750;
  color: var(--color-on-brand);
  background: var(--color-primary);
  border-radius: var(--radius-pill);
}
i {
  width: 6px;
  height: 6px;
  border-radius: 50%;
  background: currentColor;
}
.description {
  min-width: 0;
  flex: 1;
  gap: 12px;
  color: var(--color-text);
}
.description strong,
.description span {
  overflow: hidden;
  text-overflow: ellipsis;
}
.description strong {
  font-size: 14px;
  font-weight: 700;
  color: var(--color-heading);
}
.description span {
  flex-shrink: 0;
  font-size: 13px;
}
.entry {
  flex: 1;
  min-width: 0;
  gap: 14px;
}
.view {
  font-size: 13px;
  font-weight: 700;
}
@media (prefers-reduced-motion: no-preference) {
  .fade-enter-active,
  .fade-leave-active {
    transition: opacity 0.35s ease;
  }
  .fade-leave-active {
    position: absolute;
    inset: 0 4.5rem 0 16px;
    pointer-events: none;
  }
  .fade-enter-from,
  .fade-leave-to {
    opacity: 0;
  }
}
@media (max-width: 580px) {
  button.upcoming-strip {
    height: 42px;
    gap: 7px;
    padding-inline: 9px;
  }
  .countdown {
    gap: 4px;
    padding: 3px 6px;
    font-size: 11px;
  }
  .description {
    gap: 6px;
  }
  .description strong {
    font-size: 13px;
  }
  .description span {
    font-size: 11px;
    max-width: 50%;
  }
  .view {
    font-size: 12px;
  }
  .entry {
    gap: 7px;
  }
  .fade-leave-active {
    left: 9px;
    right: 3.5rem;
  }
  i {
    width: 5px;
    height: 5px;
  }
}
</style>
