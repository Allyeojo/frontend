<script setup>
import { computed, onMounted, onBeforeUnmount } from 'vue'
import PlaceThumbnail from './PlaceThumbnail.vue'

const props = defineProps({ rows: { type: Array, required: true } })
const emit = defineEmits(['complete'])
// Keep the sequence short even for a large ballot; animate every voted candidate.
const interval = computed(() => Math.min(180, 2200 / Math.max(1, props.rows.length)))
let timer
onMounted(() => {
  const reduced = window.matchMedia('(prefers-reduced-motion: reduce)').matches
  timer = setTimeout(
    () => emit('complete'),
    reduced ? 100 : 1200 + props.rows.length * interval.value,
  )
})
onBeforeUnmount(() => clearTimeout(timer))
</script>

<template>
  <section class="ballot-show" aria-label="투표 결과 집계" role="status">
    <span class="eyebrow">VOTING CLOSED</span>
    <h2>소중한 한 표를 모았어요!</h2>
    <p>
      {{
        rows.length
          ? `${rows.length}곳의 여행 후보를 투표함에 담는 중이에요.`
          : '투표가 종료됐어요. 후보를 함께 살펴봐요.'
      }}
    </p>
    <div class="ballot-scene" aria-hidden="true">
      <div
        class="ballot-paper"
        v-for="(row, index) in rows"
        :key="row.id"
        :style="{ '--delay': index * interval + 'ms', '--angle': ((index % 3) - 1) * 12 + 'deg' }"
      >
        <PlaceThumbnail :place="row.place" />
        <div>
          <strong>{{ row.place.title }}</strong
          ><small>{{ row.voteCount }}표</small>
        </div>
        <span>✓</span>
      </div>
      <div class="ballot-box">
        <div class="lid"><span></span></div>
        <div class="box-front">
          <div class="box-label">
            <span>✓</span><strong>여행담 투표함</strong><small>우리의 여행, 함께 결정해요</small>
          </div>
        </div>
      </div>
    </div>
    <button type="button" @click="emit('complete')">결과 바로 보기 →</button>
  </section>
</template>

<style scoped>
.ballot-show {
  min-height: 410px;
  padding: 28px 16px 24px;
  text-align: center;
  overflow: hidden;
  border: 1px solid var(--color-border);
  border-radius: 24px;
  background:
    radial-gradient(ellipse at 50% 100%, var(--sky, #e6edff), transparent 75%),
    var(--color-background);
}
.eyebrow {
  font-size: 0.72rem;
  font-weight: 800;
  letter-spacing: 0.18em;
  color: var(--color-primary);
}
.ballot-show h2 {
  font-size: clamp(1.5rem, 4vw, 2.2rem);
  margin: 8px 0;
}
.ballot-show p {
  color: var(--ink-muted);
}
.ballot-scene {
  height: 275px;
  width: min(100%, 400px);
  position: relative;
  margin: auto;
  perspective: 700px;
}
.ballot-paper {
  position: absolute;
  left: 50%;
  top: 7px;
  width: min(210px, 82%);
  height: 90px;
  background: #fff;
  color: #263455;
  display: flex;
  gap: 9px;
  align-items: center;
  text-align: left;
  padding: 12px;
  border-radius: 9px;
  box-shadow: 0 8px 20px #243d7b30;
  border: 1px dashed #a5b7da;
  opacity: 0;
  animation: drop 950ms cubic-bezier(0.45, 0.05, 0.32, 1) var(--delay) both;
  z-index: 1;
}
.ballot-paper .thumb {
  width: 48px;
  height: 52px;
  flex: none;
  border-radius: 5px;
}
.ballot-paper div:not(.thumb) {
  flex: 1;
  min-width: 0;
  display: grid;
  gap: 3px;
  font-size: 0.85rem;
}
.ballot-paper strong {
  overflow: hidden;
  white-space: nowrap;
  text-overflow: ellipsis;
}
.ballot-paper small {
  color: #6c7da1;
}
.ballot-paper > span {
  color: #5374cd;
  font-weight: 800;
}
.ballot-box {
  position: absolute;
  left: 50%;
  bottom: 15px;
  width: 230px;
  transform: translateX(-50%);
  filter: drop-shadow(0 15px 14px #2b408a25);
}
.lid {
  position: relative;
  height: 43px;
  background: linear-gradient(135deg, #99aaff, #526bc6);
  clip-path: polygon(13% 0, 87% 0, 100% 100%, 0 100%);
  z-index: 2;
  display: grid;
  place-items: center;
}
.lid span {
  width: 45%;
  height: 7px;
  transform: translateY(-3px);
  background: #263c86;
  box-shadow: inset 0 2px 3px #172452;
  border-radius: 3px;
}
.box-front {
  height: 120px;
  border-radius: 0 0 12px 12px;
  background: linear-gradient(145deg, #6f88e3, #425cb8);
  padding: 15px;
  color: white;
  position: relative;
  z-index: 3;
}
.box-label {
  border: 1px solid #ffffff70;
  border-radius: 8px;
  display: grid;
  justify-items: center;
  padding: 7px;
  background: #ffffff19;
}
.box-label strong {
  font-size: 1.04rem;
}
.box-label span {
  font-size: 1.4rem;
  font-weight: bold;
}
.box-label small {
  font-size: 0.69rem;
}
.ballot-show button {
  background: transparent;
  color: var(--color-primary);
  border: 1px solid var(--color-border);
  border-radius: 999px;
  padding: 8px 18px;
  font-weight: 700;
}
@keyframes drop {
  0% {
    opacity: 0;
    transform: translate(-50%, -35px) rotate(var(--angle)) scale(0.85);
  }
  22%,
  45% {
    opacity: 1;
    transform: translate(-50%, 0) rotate(var(--angle)) scale(1);
  }
  84% {
    opacity: 1;
    transform: translate(-50%, 125px) rotate(0deg) scale(0.65, 0.72);
  }
  100% {
    opacity: 0;
    transform: translate(-50%, 165px) rotate(0deg) scale(0.55, 0.65);
  }
}
@media (prefers-reduced-motion: reduce) {
  .ballot-paper {
    animation: none;
    display: none;
  }
}
</style>
