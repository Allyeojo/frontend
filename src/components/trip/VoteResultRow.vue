<script setup>
import PlaceThumbnail from './PlaceThumbnail.vue'

defineProps({
  candidate: { type: Object, required: true },
  place: Object,
  rank: Number,
  selected: Boolean,
  editing: Boolean,
  confirmed: Boolean,
  disabled: Boolean,
})
defineEmits(['toggle'])
</script>

<template>
  <component
    :is="editing ? 'label' : 'article'"
    class="result-row"
    :class="{ 'is-selected': selected, 'is-editable': editing, 'is-disabled': editing && disabled }"
  >
    <PlaceThumbnail
      :place="place || { name: candidate.placeId, category: '여행지' }"
      fallback="category"
      class="result-photo"
    />
    <div class="result-info">
      <h3>{{ place?.name || candidate.placeId }}</h3>
      <div class="result-meta">
        <span v-if="rank" class="result-rank" :class="{ 'is-first': rank === 1 }">
          {{ rank }}위
        </span>
        <span class="result-meta-line">
          <template v-if="place?.category">{{ place.category }} · </template>
          <strong>{{ candidate.votes }}</strong
          >표
        </span>
      </div>
    </div>
    <div v-if="editing" class="result-toggle">
      <!-- Preserve the native checkbox for keyboard/assistive technology, but style
           the label as a full-row selection target instead of a visible form control. -->
      <input
        class="selection-input"
        type="checkbox"
        :checked="selected"
        :disabled="disabled"
        :aria-label="(place?.name || candidate.placeId) + ' 채택'"
        @change="$emit('toggle', $event.target.checked)"
      />
      <span class="selection-pill">{{ selected ? '선택됨 ✓' : '채택' }}</span>
    </div>
    <span v-else-if="confirmed && selected" class="result-status">채택 완료</span>
    <span v-else-if="confirmed" class="result-status muted-status">미채택</span>
  </component>
</template>

<style scoped>
.result-row {
  display: grid;
  grid-template-columns: 80px minmax(0, 1fr) auto;
  align-items: center;
  gap: 12px;
  min-width: 0;
  padding: 9px 10px;
  border: 1px solid var(--color-border);
  border-left-width: 3px;
  border-radius: 12px;
  background: var(--color-background);
  transition:
    border-color 0.18s,
    background-color 0.18s;
}
.result-row.is-editable {
  cursor: pointer;
}
.result-row.is-editable:not(.is-disabled):not(.is-selected):hover {
  border-color: var(--color-border-hover);
  background: #f8fafc;
}
.result-row.is-disabled {
  cursor: not-allowed;
}
.result-row.is-selected {
  border-color: #c2d4eb;
  border-left-color: #376da8;
  background: #f0f6fd;
}
.result-row:has(input:focus-visible) {
  outline: 2px solid var(--color-primary);
  outline-offset: 2px;
}
.result-photo {
  width: 80px;
  height: 80px;
  border-radius: 8px;
  flex-shrink: 0;
}
.result-info {
  display: grid;
  gap: 6px;
  min-width: 0;
}
.result-info h3 {
  font-size: 1rem;
  line-height: 1.35;
  font-weight: 750;
  overflow-wrap: anywhere;
}
.result-meta {
  display: flex;
  align-items: center;
  flex-wrap: wrap;
  gap: 5px 8px;
  font-size: 0.78rem;
  color: var(--ink-muted);
  line-height: 1.3;
}
.result-meta-line {
  overflow-wrap: anywhere;
  font-variant-numeric: tabular-nums;
}
.result-meta-line strong {
  font-weight: 750;
  color: var(--color-primary);
}
.result-meta .result-rank {
  flex: none;
  white-space: nowrap;
  font-size: 0.69rem;
  font-weight: 750;
  background: #e9f1fc;
  color: #315c91;
  border-radius: 5px;
  padding: 3px 6px;
}
.result-meta .result-rank.is-first {
  background: #fff0cf;
  color: #87520d;
}
.result-toggle {
  display: flex;
  align-items: center;
  justify-content: flex-end;
  min-height: 36px;
  position: relative;
}
.selection-input {
  position: absolute;
  width: 1px;
  height: 1px;
  padding: 0;
  margin: 0;
  overflow: hidden;
  clip-path: inset(50%);
  white-space: nowrap;
}
.selection-pill {
  display: inline-flex;
  align-items: center;
  justify-content: center;
  min-width: 50px;
  min-height: 28px;
  padding: 4px 9px;
  border: 1px solid var(--color-border);
  background: #f8fafc;
  color: var(--ink-muted);
  font-size: 0.75rem;
  font-weight: 700;
  border-radius: 999px;
  white-space: nowrap;
}
.is-selected .selection-pill {
  background: #dceafb;
  border-color: #bdd4f0;
  color: #234d82;
}
.is-editable:not(.is-disabled):not(.is-selected):hover .selection-pill {
  border-color: #a9bfdc;
  color: var(--color-primary);
}
.is-disabled .selection-pill {
  opacity: 0.7;
}
.result-status {
  color: var(--color-primary);
  font-size: 0.77rem;
  font-weight: 750;
  white-space: nowrap;
}
.result-status.muted-status {
  color: var(--ink-muted);
  font-weight: 500;
}
@container (max-width: 450px) {
  .result-row {
    grid-template-columns: 72px minmax(0, 1fr) auto;
    padding: 8px;
    gap: 9px;
  }
  .result-photo {
    width: 72px;
    height: 72px;
  }
  .result-info h3 {
    font-size: 0.93rem;
  }
}
@container (max-width: 345px) {
  .selection-pill {
    min-width: 0;
    padding-inline: 6px;
    font-size: 0.69rem;
  }
  .result-meta {
    gap: 4px 6px;
  }
}
@media (prefers-reduced-motion: reduce) {
  .result-row {
    transition: none;
  }
}
</style>
