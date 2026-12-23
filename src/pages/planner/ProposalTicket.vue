<script setup>
import { ref, watch } from 'vue'

const props = defineProps({ region: String, summary: String, places: Array, sending: Boolean })
const emit = defineEmits(['sent'])
const stage = ref(null)
watch(
  () => props.sending,
  (active, _, cleanup) => {
    if (!active) return
    stage.value.closest('dialog')?.scrollTo(0, 0)
    const fallback = setTimeout(() => emit('sent'), 3000)
    cleanup(() => clearTimeout(fallback))
  },
)
</script>

<template>
  <section ref="stage" class="stage" :class="{ flying: sending }">
    <div v-if="sending" class="mail behind" aria-hidden="true">
      <div class="lining"></div>
      <div class="flap"></div>
    </div>
    <div class="pass">
      <div class="band">
        <span aria-hidden="true">✈</span>
        <div><small>BOARDING PASS</small><strong>여행담에 제안하기</strong></div>
      </div>
      <div class="summary">
        <div class="destination">
          <div>
            <small>DESTINATION</small><strong>{{ region }}</strong>
          </div>
          <div class="trail" aria-hidden="true">✈</div>
          <div>
            <small>STOPS</small><strong>{{ String(places.length).padStart(2, '0') }}</strong>
          </div>
        </div>
        <p>{{ summary }}</p>
        <ol>
          <li v-for="(place, i) in places" :key="place.id">
            <span>{{ i + 1 }}</span
            >{{ place.name }}
          </li>
        </ol>
      </div>
    </div>
    <div class="stub" aria-hidden="true"><span>HARU AIR</span><i></i><span>✈</span></div>
    <div v-if="sending" class="mail" aria-hidden="true" @animationend.self="emit('sent')">
      <div class="pocket"></div>
      <div class="flap"></div>
    </div>
  </section>
</template>

<style scoped>
.stage {
  position: relative;
  color: var(--color-primary);
  --pad: clamp(16px, 5vw, 26px);
}
.pass {
  background: white;
  overflow: hidden;
}
.band {
  display: flex;
  align-items: center;
  gap: 14px;
  background: var(--color-primary);
  color: white;
  padding: 16px var(--pad);
}
.band span {
  font-size: 30px;
  transform: rotate(-20deg);
}
.band strong {
  font-size: 1.14rem;
}
small,
.stub {
  display: block;
  font: 700 0.72rem var(--flight-type);
  letter-spacing: 0.15em;
}
.band small {
  color: #c6d9f7;
  margin-bottom: 3px;
}
.summary {
  padding: 16px var(--pad) 18px;
}
.destination {
  display: flex;
  align-items: center;
  gap: 20px;
}
.destination strong {
  display: block;
  font-size: 1.8rem;
  line-height: 1.25;
  margin-top: 3px;
}
.destination small {
  color: var(--ink-muted);
}
.trail {
  flex: 1;
  text-align: center;
  font-size: 22px;
  background: linear-gradient(to right, #b6c7da 42%, transparent 42% 58%, #b6c7da 58%) center/100%
    1px no-repeat;
}
.summary p {
  text-wrap: balance;
  font-size: 0.84rem;
  color: var(--ink-muted);
  margin: 6px 0 14px;
}
ol {
  list-style: none;
  margin: 0;
  padding: 0;
}
li {
  display: flex;
  align-items: center;
  position: relative;
  gap: 12px;
  font-weight: 600;
  font-size: 1rem;
  line-height: 1.4;
}
li + li {
  padding-top: 12px;
}
li:not(:last-child)::before {
  content: '';
  position: absolute;
  left: 12px;
  top: 50%;
  height: calc(100% + 12px);
  border-left: 1px dashed #91a9c4;
}
li span {
  flex: none;
  display: grid;
  place-items: center;
  position: relative;
  border-radius: 50%;
  height: 25px;
  width: 25px;
  background: var(--sky);
  font: 700 0.8rem var(--flight-type);
}
li:first-child span {
  background: var(--color-primary);
  color: white;
}
.stub {
  display: flex;
  align-items: center;
  gap: 16px;
  padding: 12px var(--pad);
  background: white;
  position: relative;
  border-top: 2px dashed #b4c3d4;
}
.stub::before,
.stub::after {
  content: '';
  position: absolute;
  top: -10px;
  width: 18px;
  height: 18px;
  border-radius: 50%;
  background: var(--color-primary);
}
.stub::before {
  left: -9px;
}
.stub::after {
  right: -9px;
}
.stub i {
  height: 24px;
  flex: 1;
  background: repeating-linear-gradient(
    90deg,
    currentColor 0 2px,
    transparent 2px 4px,
    currentColor 4px 5px,
    transparent 5px 7px,
    currentColor 7px 11px,
    transparent 11px 14px,
    currentColor 14px 15px,
    transparent 15px 17px
  );
}
.stub span:last-child {
  font-size: 18px;
}
.flying {
  padding-top: 12px;
  isolation: isolate;
}
.flying .pass {
  border-radius: 14px 14px 0 0;
  transform-origin: bottom center;
  animation: insert 2.6s ease-in-out both;
}
.flying .stub {
  transform-origin: 100% 0;
  animation: tear 0.85s ease-in both;
}
.mail {
  position: absolute;
  bottom: 30px;
  width: 64%;
  height: 148px;
  left: 18%;
  animation: post 2.6s ease-in-out both;
}
.lining,
.pocket,
.flap {
  position: absolute;
  inset: 0;
  border-radius: 6px;
}
.lining {
  background: #142e54;
}
.pocket {
  background: linear-gradient(150deg, #426491, #1c3e6e);
  clip-path: polygon(0 0, 50% 57%, 100% 0, 100% 100%, 0 100%);
}
.pocket::after {
  content: '';
  position: absolute;
  inset: 0;
  background: linear-gradient(#416391, #244878);
  clip-path: polygon(0 100%, 50% 48%, 100% 100%);
}
.flap {
  background: #5476a2;
  clip-path: polygon(0 0, 100% 0, 50% 62%);
  transform-origin: top;
  animation: fold 2.6s ease-in-out both;
  backface-visibility: hidden;
}
.behind {
  z-index: -1;
}
.behind .flap {
  backface-visibility: visible;
  background: #142e54;
}
@keyframes tear {
  0% {
    transform: rotate(0);
  }
  52% {
    transform: rotate(-8deg) translateY(4px);
  }
  100% {
    transform: translate(-28%, 110px) rotate(-19deg);
    opacity: 0;
  }
}
@keyframes insert {
  0%,
  12% {
    transform: none;
  }
  36%,
  43% {
    transform: translateY(-132px) scale(0.35);
  }
  62%,
  100% {
    transform: translateY(-4px) scale(0.26);
  }
  0%,
  62% {
    opacity: 1;
  }
  65%,
  100% {
    opacity: 0;
  }
}
@keyframes post {
  0%,
  20% {
    transform: translateY(120%);
    opacity: 0;
  }
  40%,
  77% {
    transform: none;
    opacity: 1;
  }
  83% {
    transform: translate(-5%, 5px) rotate(-5deg);
  }
  100% {
    transform: translate(160%, -230px) rotate(-24deg);
    opacity: 0;
  }
}
@keyframes fold {
  0%,
  61% {
    transform: rotateX(180deg);
  }
  76%,
  100% {
    transform: rotateX(0);
  }
}
</style>
