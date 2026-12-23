<script setup>
import { walkLabel } from './walkLabel.js'
import { ref, watch, onBeforeUnmount } from 'vue'

const props = defineProps({
  places: Array,
  legs: Object,
  stays: Object,
  notes: Object,
  dayOf: Function,
  group: Function,
  selected: String,
  disabled: Boolean,
})
const checkedIds = defineModel('checkedIds', { type: Array, default: () => [] })
const emit = defineEmits(['select', 'move', 'replace', 'remove'])
const list = ref(null)
const editing = ref('')
const menu = ref('')
const drag = ref(null)
let frame
function sameDay(a, b) {
  const first = props.places[a],
    last = props.places[b]
  return first && last && props.dayOf(first.id) === props.dayOf(last.id)
}
function toggle(id) {
  editing.value = editing.value === id ? '' : id
  emit('select', editing.value)
}
watch(
  () => props.selected,
  (id) => {
    if (id !== editing.value) editing.value = ''
    menu.value = ''
  },
)
watch(
  menu,
  (id) => {
    if (id) list.value?.querySelector('.options')?.scrollIntoView({ block: 'nearest' })
  },
  { flush: 'post' },
)
function action(type, p) {
  menu.value = ''
  emit(type, p)
}
function begin(e, i) {
  if (!e.isPrimary || e.button !== 0 || props.disabled) return
  menu.value = ''
  e.currentTarget.setPointerCapture(e.pointerId)
  drag.value = { from: i, to: i, y: e.clientY, offset: 0 }
}
function track() {
  const d = drag.value
  if (!d) return
  const panel = list.value.closest('[data-timeline-scroll]')
  const viewport = panel?.getBoundingClientRect()
  const speed =
    d.y < (viewport?.top ?? 0) + 48
      ? -10
      : d.y > (viewport?.bottom ?? window.innerHeight) - 48
        ? 10
        : 0
  if (speed) (panel ?? window).scrollBy(0, speed)
  const grips = list.value.querySelectorAll('.grip')
  const bounds = grips[d.from].getBoundingClientRect()
  d.offset = d.y - bounds.top - bounds.height / 2
  let closest = Infinity
  grips.forEach((el, index) => {
    if (!sameDay(d.from, index)) return
    const box = el.getBoundingClientRect()
    const delta = Math.abs(d.y - box.top - box.height / 2)
    if (delta < closest) {
      closest = delta
      d.to = index
    }
  })
  if (speed) frame = requestAnimationFrame(track)
}
function movePointer(e) {
  if (!drag.value || !e.currentTarget.hasPointerCapture(e.pointerId)) return
  drag.value.y = e.clientY
  cancelAnimationFrame(frame)
  track()
}
function cancel() {
  menu.value = ''
  reset()
}
function reset() {
  cancelAnimationFrame(frame)
  drag.value = null
}
function drop(e) {
  if (!drag.value || !e.currentTarget.hasPointerCapture(e.pointerId)) return
  const { from, to } = drag.value
  reset()
  if (!props.disabled && from !== to) emit('move', from, to)
}
watch(() => [props.disabled, props.places], reset)
onBeforeUnmount(reset)
</script>

<template>
  <ol
    v-if="places.length"
    ref="list"
    class="course-timeline"
    aria-label="방문 순서"
    @keydown.esc="cancel"
  >
    <li
      v-for="(p, i) in places"
      :key="p.id"
      :class="{
        connected: sameDay(i, i + 1),
        before: drag?.to === i && drag.from > i,
        after: drag?.to === i && drag.from < i,
      }"
    >
      <div v-if="i && !sameDay(i - 1, i)" class="date">{{ dayOf(p.id) }}</div>
      <div class="row">
        <button
          type="button"
          class="grip"
          :aria-label="p.name + ' 순서 변경, 드래그 또는 위아래 방향키'"
          title="같은 날 안에서 드래그하거나 방향키로 이동"
          :disabled="!sameDay(i, i - 1) && !sameDay(i, i + 1)"
          @pointerdown="begin($event, i)"
          @pointermove="movePointer"
          @pointerup="drop"
          @lostpointercapture="reset"
          @pointercancel="reset"
          @keydown.up.prevent="emit('move', i, i - 1)"
          @keydown.down.prevent="emit('move', i, i + 1)"
        >
          <svg viewBox="0 0 12 20" width="12" height="20" fill="currentColor" aria-hidden="true">
            <circle
              v-for="n in 6"
              :key="n"
              :cx="n % 2 ? 3 : 9"
              :cy="4 + Math.floor((n - 1) / 2) * 6"
              r="1.55"
            />
          </svg>
        </button>
        <span class="number">{{ i + 1 }}</span>
        <div
          class="card"
          :class="{ picked: p.id === selected, dragging: drag?.from === i }"
          :style="drag?.from === i ? { transform: 'translateY(' + drag.offset + 'px)' } : null"
        >
          <div class="top">
            <label class="check-place">
              <input
                v-model="checkedIds"
                type="checkbox"
                :value="p.id"
                :aria-label="p.name + ' 여행담 제안 선택'"
              />
            </label>
            <button
              type="button"
              class="info"
              :title="p.name"
              :aria-expanded="editing === p.id"
              @click="toggle(p.id)"
            >
              <span class="meta"
                ><strong>{{ legs[p.id]?.arrival || '방문 예정' }}</strong> · {{ group(p) }} ·
                {{ stays[p.id] ?? p.minutes }}분</span
              >
              <span class="name">{{ p.name }}</span>
              <span v-if="notes[p.id] && editing !== p.id" class="note">{{ notes[p.id] }}</span>
            </button>
            <div
              class="place-actions"
              @focusout="!$event.currentTarget.contains($event.relatedTarget) && (menu = '')"
            >
              <button
                type="button"
                class="more"
                :aria-label="p.name + ' 더보기'"
                :aria-expanded="menu === p.id"
                @click="menu = menu === p.id ? '' : p.id"
              >
                ⋯
              </button>
              <div v-if="menu === p.id" class="options">
                <button type="button" @click="action('replace', p)">교체</button>

                <button type="button" class="danger" @click="action('remove', p)">삭제</button>
              </div>
            </div>
          </div>
          <Transition
            ><div v-if="editing === p.id" class="editor">
              <div><slot :place="p" /></div></div
          ></Transition>
        </div>
      </div>
      <div v-if="sameDay(i, i + 1)" class="walk">
        <template v-if="Number.isFinite(legs[places[i + 1].id]?.km)">
          <svg
            width="14"
            height="16"
            viewBox="0 0 16 18"
            fill="none"
            stroke="currentColor"
            stroke-linecap="round"
            stroke-linejoin="round"
            stroke-width="1.5"
            aria-hidden="true"
          >
            <circle cx="10" cy="2.5" r="1.4" />
            <path d="M3 9l1-3 4-1 3 4h2M8 5l-1 5 4 2v4M7 10l-2 5-3 1" />
          </svg>
          {{ walkLabel(legs[places[i + 1].id].km * 1.3, legs[places[i + 1].id].travelMinutes) }}
        </template>
      </div>
    </li>
  </ol>
</template>

<style scoped>
.course-timeline {
  list-style: none;
  margin: 4px 0 14px;
  padding: 12px 12px 12px 2px;
  background: var(--cloud);
  border-radius: 16px;
}
li,
.row,
.place-actions {
  position: relative;
}
.row,
.top,
.walk {
  display: flex;
  align-items: flex-start;
}
.course-timeline button {
  font: inherit;
  color: inherit;
  border: none;
  background: none;
  cursor: pointer;
  padding: 0;
}
.course-timeline .grip {
  width: 26px;
  height: 44px;
  margin-top: 16px;
  display: grid;
  place-items: center;
  flex: none;
  touch-action: none;
  cursor: grab;
  color: #949baa;
}
.grip:active {
  cursor: grabbing;
}
.grip:disabled {
  opacity: 0.3;
  cursor: default;
}
.number {
  display: grid;
  place-items: center;
  width: 28px;
  height: 28px;
  flex: none;
  border-radius: 50%;
  background: var(--sky);
  color: var(--color-primary);
  margin: 24px 12px 0 0;
  font-size: 13px;
  font-weight: 700;
}
.connected .row:before {
  content: '';
  position: absolute;
  left: 39px;
  top: 55px;
  height: calc(100% + 4px);
  border-left: 2px dotted var(--color-border);
}
.card {
  flex: 1;
  min-width: 0;
  background: white;
  border: 1px solid var(--color-border);
  box-shadow: 0 2px 5px #18213806;
  border-radius: 14px;
}
.card.picked {
  border-color: var(--color-primary);
}
.row:has(.picked) .number {
  background: var(--color-primary);
  color: white;
}
.check-place {
  display: grid;
  place-items: center;
  width: 38px;
  min-height: 76px;
  cursor: pointer;
}
.check-place input {
  width: 17px;
  height: 17px;
  accent-color: var(--color-primary);
  cursor: pointer;
}
.card:has(input:checked) {
  background: var(--sky);
}
.course-timeline .info {
  display: grid;
  align-content: center;
  align-items: center;
  grid-template-columns: minmax(0, 1fr) auto;
  column-gap: 0.5rem;
  flex: 1;
  min-width: 0;
  text-align: left;
  padding: 13px 0;
  min-height: 76px;
  border-radius: 14px;
}

.meta,
.note,
.name {
  display: block;
}
.meta,
.note,
.walk,
.date {
  font-size: 12px;
  color: var(--ink-muted);
}
.meta strong {
  font-size: 14px;
  color: var(--color-heading);
  font-weight: 750;
  margin-right: 3px;
}
.name {
  grid-area: 1 / 1;
  overflow: hidden;
  white-space: nowrap;
  text-overflow: ellipsis;
  font-size: 16px;
  font-weight: 700;
  line-height: 1.4;
  overflow-wrap: anywhere;
}
.note {
  grid-column: 1/-1;
  white-space: nowrap;
  overflow: hidden;
  text-overflow: ellipsis;
  margin-top: 4px;
}
.walk,
.date {
  height: 38px;
  align-items: center;
  gap: 5px;
  padding-left: 80px;
}
.date {
  display: flex;
  font-weight: 700;
}
.course-timeline .more {
  width: 36px;
  height: 36px;
  margin: 7px;
  color: #757c8e;
  font-size: 21px;
  border-radius: 10px;
}
.more:hover,
.more[aria-expanded='true'],
.options button:hover {
  background: var(--sky);
  color: var(--color-primary);
}
.options {
  position: absolute;
  z-index: 5;
  right: 7px;
  top: 42px;
  background: white;
  padding: 5px;
  border-radius: 12px;
  box-shadow: 0 6px 24px #20203620;
  border: 1px solid var(--color-border);
  font-size: 14px;
  white-space: nowrap;
}
.options button {
  display: block;
  width: 100%;
  padding: 9px 13px;
  text-align: left;
  border-radius: 8px;
}
.options .danger {
  color: #bc3652;
}
.editor {
  display: grid;
  grid-template-rows: 1fr;
  transition: grid-template-rows 0.2s;
}
.editor > div {
  overflow: hidden;
  min-width: 0;
}
.v-enter-from,
.v-leave-to {
  grid-template-rows: 0fr;
}
.dragging {
  position: relative;
  z-index: 3;
  box-shadow: 0 8px 22px #32236620;
  opacity: 0.88;
  pointer-events: none;
}
.before .card {
  box-shadow: 0 -3px var(--color-primary);
}
.after .card {
  box-shadow: 0 3px var(--color-primary);
}
@media (max-width: 520px) {
  .course-timeline {
    padding-right: 5px;
  }
  .number {
    margin-right: 6px;
  }
  .course-timeline .more {
    margin: 5px 1px;
  }
  .walk {
    padding-left: 68px;
  }
}
@media (prefers-reduced-motion: reduce) {
  .editor {
    transition: none;
  }
}
@container (max-width:480px) {
  .course-timeline .info {
    grid-template-columns: minmax(0, 1fr);
  }
  .meta {
    font-size: 0.7rem;
  }
}
</style>
