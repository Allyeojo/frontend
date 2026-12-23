<script setup>
import { computed, ref } from 'vue'
import { travelApi } from '@/services/travelApi'
import VoteResultRow from './VoteResultRow.vue'

const props = defineProps({ room: Object })
const emit = defineEmits(['refresh', 'confirmed'])
const selected = ref([]),
  busy = ref(false),
  error = ref('')
const rows = computed(() =>
  [...props.room.candidates].sort(
    (a, b) => b.votes - a.votes || a.placeId.localeCompare(b.placeId),
  ),
)
const editing = computed(() => props.room.host === 'me' && !props.room.confirmedIds.length)
const confirmed = computed(() => props.room.confirmedIds.length > 0)
const places = computed(() => new Map(props.room.places.map((p) => [p.id, p])))
const chosen = computed(() =>
  editing.value
    ? selected.value.filter((id) => rows.value.some((c) => c.placeId === id))
    : props.room.confirmedIds,
)
const selectedCount = computed(() => chosen.value.length)
const voted = computed(() => rows.value.filter((c) => c.votes > 0))
const unvoted = computed(() => rows.value.filter((c) => !c.votes))
const hiddenSelectedCount = computed(
  () => unvoted.value.filter((candidate) => chosen.value.includes(candidate.placeId)).length,
)
const rank = (c) => 1 + voted.value.filter((other) => other.votes > c.votes).length
const isSelected = (id) => chosen.value.includes(id)
const selectionDisabled = (id) => busy.value || (selectedCount.value >= 100 && !isSelected(id))

function toggle(id, checked) {
  if (!editing.value || selectionDisabled(id) || checked === isSelected(id)) return
  selected.value = checked ? [...chosen.value, id] : chosen.value.filter((p) => p !== id)
}

async function confirm() {
  if (!editing.value || busy.value || !selectedCount.value) return
  busy.value = true
  error.value = ''
  try {
    await travelApi.request(
      '/rooms/' + encodeURIComponent(props.room.id) + '/confirmation',
      'PUT',
      { placeIds: chosen.value },
    )
    emit('confirmed')
  } catch (e) {
    error.value = e.message
    emit('refresh')
  } finally {
    busy.value = false
  }
}
</script>

<template>
  <div class="confirmation">
    <section class="stage-card stage-body results-panel" aria-labelledby="results-title">
      <header class="results-header">
        <div class="results-heading">
          <h2 id="results-title">투표 결과</h2>
          <p v-if="editing">득표순 · 의논 후 방문할 여행지를 선택해 주세요.</p>
          <p v-else-if="confirmed">함께 확정한 여행지를 확인해 보세요.</p>
          <p v-else>방장이 동행인과 의논하며 여행지를 채택하고 있어요.</p>
        </div>
        <span class="selection-count" :class="{ filled: selectedCount > 0 }" role="status">
          {{
            confirmed
              ? selectedCount + '곳 확정'
              : editing
                ? selectedCount + '곳 선택'
                : '확정 대기'
          }}
        </span>
      </header>

      <p v-if="!voted.length" class="empty-results">
        득표한 후보가 없어요. 아래 미득표 후보를 열어 여행지를 선택할 수 있어요.
      </p>
      <div v-else class="result-grid">
        <VoteResultRow
          v-for="(candidate, i) in voted"
          :key="candidate.placeId"
          class="result-reveal"
          :style="{ '--result-delay': Math.min(i, 10) * 65 + 'ms' }"
          :candidate="candidate"
          :place="places.get(candidate.placeId)"
          :rank="rank(candidate)"
          :selected="isSelected(candidate.placeId)"
          :editing="editing"
          :confirmed="confirmed"
          :disabled="selectionDisabled(candidate.placeId)"
          @toggle="toggle(candidate.placeId, $event)"
        />
      </div>

      <details v-if="unvoted.length" class="unvoted-results">
        <summary>
          <span class="unvoted-heading">
            <strong>미득표 후보</strong>
            <span>{{ unvoted.length }}곳 · 0표</span>
            <span v-if="hiddenSelectedCount" class="hidden-count">
              {{ hiddenSelectedCount }}곳 {{ confirmed ? '확정' : '선택' }}
            </span>
          </span>
          <span class="unvoted-chevron" aria-hidden="true">⌄</span>
        </summary>
        <div class="result-grid unvoted-grid">
          <VoteResultRow
            v-for="candidate in unvoted"
            :key="candidate.placeId"
            :candidate="candidate"
            :place="places.get(candidate.placeId)"
            :selected="isSelected(candidate.placeId)"
            :editing="editing"
            :confirmed="confirmed"
            :disabled="selectionDisabled(candidate.placeId)"
            @toggle="toggle(candidate.placeId, $event)"
          />
        </div>
      </details>

      <footer v-if="editing" class="selection-bar" :class="{ 'has-selection': selectedCount > 0 }">
        <div class="selection-total">
          선택 <strong>{{ selectedCount }}곳</strong>
        </div>
        <button
          type="button"
          class="confirm-action"
          :disabled="busy || selectedCount === 0"
          @click="confirm"
        >
          {{ busy ? '확정 중…' : '채택 완료 · 일정 만들기 →' }}
        </button>
        <p v-if="error" class="selection-error" role="alert">{{ error }}</p>
      </footer>
    </section>
  </div>
</template>

<style scoped>
.confirmation {
  min-width: 0;
}
.results-panel {
  min-width: 0;
}
.results-header {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 12px;
  flex-wrap: wrap;
  padding-bottom: 15px;
  margin-bottom: 14px;
  border-bottom: 1px solid var(--color-border);
}
.results-heading {
  display: flex;
  align-items: baseline;
  flex-wrap: wrap;
  gap: 5px 12px;
  min-width: 0;
  flex: 1;
}
.results-heading h2 {
  font-size: 1.2rem;
  font-weight: 800;
  white-space: nowrap;
}
.results-heading p {
  font-size: 0.83rem;
  color: var(--ink-muted);
  line-height: 1.45;
}
.selection-count {
  flex: none;
  white-space: nowrap;
  font-size: 0.8rem;
  font-weight: 700;
  background: var(--color-background-soft);
  color: var(--ink-muted);
  border-radius: 999px;
  padding: 5px 11px;
}
.selection-count.filled {
  color: var(--color-primary);
  background: var(--sky);
}
.result-grid {
  display: grid;
  grid-template-columns: repeat(auto-fit, minmax(min(100%, 420px), 1fr));
  gap: 10px;
}
.result-reveal {
  animation: result-in 0.38s cubic-bezier(0.2, 0.8, 0.2, 1) var(--result-delay) both;
}
.empty-results {
  color: var(--ink-muted);
  font-size: 0.85rem;
  padding-block: 10px;
}
.unvoted-results {
  margin-top: 14px;
  border-top: 1px solid var(--color-border);
}
.unvoted-results summary {
  display: flex;
  justify-content: space-between;
  align-items: center;
  gap: 10px;
  min-height: 44px;
  padding-block: 10px;
  cursor: pointer;
  list-style: none;
  color: var(--ink-muted);
  font-size: 0.8rem;
}
.unvoted-results summary::-webkit-details-marker {
  display: none;
}
.unvoted-heading {
  display: flex;
  flex-wrap: wrap;
  align-items: baseline;
  gap: 5px 8px;
}
.unvoted-heading strong {
  font-size: 0.9rem;
  font-weight: 750;
  color: var(--color-heading);
}
.hidden-count {
  font-weight: 700;
  color: var(--color-primary);
}
.unvoted-chevron {
  display: inline-block;
  font-size: 1.25rem;
  line-height: 1;
  color: var(--color-primary);
}
.unvoted-results[open] .unvoted-chevron {
  transform: rotate(180deg);
}
.unvoted-grid {
  padding-bottom: 4px;
}
.selection-bar {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  justify-content: space-between;
  gap: 10px 14px;
  margin-top: 16px;
  padding: 12px 14px;
  border-top: 1px solid var(--color-border);
  border-radius: 0 0 10px 10px;
  background: #f8fafc;
  transition: background-color 0.18s;
}
.selection-bar.has-selection {
  background: #f0f5fc;
  border-top-color: #c2d4eb;
}
.selection-total {
  font-size: 0.88rem;
  color: var(--ink-muted);
}
.selection-total strong {
  font-size: 1.04rem;
  font-weight: 800;
  color: var(--color-primary);
}
.confirm-action {
  min-height: 44px;
  border: 0;
  border-radius: 10px;
  padding: 10px 20px;
  font-weight: 750;
  font-size: 0.9rem;
  color: var(--color-on-brand);
  background: var(--color-primary);
  border: 1px solid transparent;
  transition: background-color 0.18s;
}
.confirm-action:hover:enabled {
  background: #28548a;
}
.confirm-action:disabled {
  color: #607287;
  background: #e6edf4;
  border-color: #d9e2ec;
  cursor: not-allowed;
}
.selection-error {
  flex-basis: 100%;
  color: #9c2638;
  font-size: 0.85rem;
}
@keyframes result-in {
  from {
    opacity: 0;
    transform: translateY(-10px);
  }
  to {
    opacity: 1;
    transform: none;
  }
}
@container (max-width: 500px) {
  .results-heading {
    display: grid;
    gap: 3px;
  }
  .results-header {
    align-items: start;
  }
  .selection-bar .confirm-action {
    flex: 1 1 auto;
    padding-inline: 12px;
  }
}
@container (max-width: 340px) {
  .selection-bar .confirm-action {
    flex-basis: 100%;
  }
}
@media (prefers-reduced-motion: reduce) {
  .result-reveal {
    animation: none;
  }
  .selection-bar,
  .confirm-action {
    transition: none;
  }
}
</style>
