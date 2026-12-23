<script setup>
import { ref } from 'vue'
import { AREAS } from '@/config/places'

const cities = AREAS.filter(({ code }) => Number(code) >= 1 && Number(code) <= 8)
const city = ref(null)
const pass = ref(null)

function draw() {
  const choices = cities.filter((item) => item.code !== city.value?.code)
  city.value = choices[Math.floor(Math.random() * choices.length)]
  if (!pass.value.open) pass.value.showModal()
}
</script>

<template>
  <div class="ticket-dock">
    <button
      class="paper preview"
      type="button"
      aria-haspopup="dialog"
      aria-label="랜덤 도시 뽑기"
      @click="draw"
    >
      <span class="heading"><span>✈　BOARDING PASS</span><span>눌러서 목적지 뽑기 ↗</span></span>
      <span class="stub">
        <span><small>도착　/　DESTINATION</small><b>어디로 떠날까요?</b></span>
        <span class="seal">랜덤<br />티켓</span>
        <span class="barcode" aria-hidden="true"></span>
      </span>
      <span class="tear" aria-hidden="true"><span>✈</span></span>
    </button>
    <dialog ref="pass" aria-labelledby="draw-title" @click.self="pass.close()">
      <article class="paper issued">
        <header class="heading">
          <span>✈　BOARDING PASS</span><button aria-label="닫기" @click="pass.close()">×</button>
        </header>
        <div class="stub">
          <div><small>승객　/　PASSENGER</small><b>여행자</b></div>
          <span class="seal">탑승권</span>
        </div>
        <div class="tear" aria-hidden="true"><span>✈</span></div>
        <div class="arrival" aria-live="polite">
          <small id="draw-title">오늘의 목적지　/　ARRIVAL</small>
          <strong v-if="city" :key="city.code">{{ city.name }}</strong>
          <span class="barcode" aria-hidden="true"></span>
        </div>
        <div class="actions">
          <button @click="draw">다시 뽑기</button>
          <RouterLink v-if="city" :to="{ path: '/explore', query: { region: city.code } }"
            >{{ city.name }} 탐색하기 ↗</RouterLink
          >
        </div>
      </article>
    </dialog>
  </div>
</template>

<style scoped>
.ticket-dock {
  position: relative;
  display: flex;
  justify-content: center;
  padding-top: clamp(10px, 2.5dvh, 28px);
  font-size: clamp(12px, min(2.8vw, 1.9dvh), 18px);
}
.paper {
  --edge: var(--stamp-gold);
  color: var(--color-primary);
  background: linear-gradient(
    110deg,
    var(--paper),
    color-mix(in srgb, var(--stamp-gold) 11%, var(--paper))
  );
  border: 0.22em solid var(--edge);
  border-radius: 1.5em;
  text-align: left;
  padding: 0;
  overflow: hidden;
  box-shadow: var(--lift);
}
.preview {
  font: inherit;
  width: min(100%, 44em);
  height: max(20em, 43dvh);
  display: flex;
  flex-direction: column;
  cursor: pointer;
  rotate: -1deg;
}
.preview > span {
  width: 100%;
}
.heading,
.stub,
.actions {
  display: flex;
  align-items: center;
  justify-content: space-between;
}
.heading {
  background: var(--color-primary);
  color: var(--paper);
  padding: 0 1.6em;
  height: 3em;
  letter-spacing: 0.14em;
  font: 700 0.88em var(--flight-type);
}
.heading span {
  font-weight: 700;
}
.stub {
  padding: 0 1.5em;
  min-height: 5.8em;
  gap: 0.75em;
}
.stub small,
.arrival small {
  display: block;
  font: 700 0.76em var(--flight-type);
  letter-spacing: 0.09em;
  color: var(--ink-muted);
}
.stub b {
  display: block;
  font-size: 1.75em;
  line-height: 1.3;
  font-weight: 800;
  letter-spacing: -0.055em;
  margin-top: 0.15em;
}
.seal {
  background: color-mix(in srgb, var(--stamp-gold) 35%, var(--paper));
  color: var(--color-primary);
  width: 4.4em;
  aspect-ratio: 1;
  flex: none;
  display: grid;
  place-items: center;
  text-align: center;
  line-height: 1.15;
  font-weight: 800;
  border-radius: 50%;
  border: 0.15em dashed var(--stamp-red);
  rotate: 10deg;
  font-size: 0.9em;
}
.barcode {
  display: block;
  width: 9em;
  height: 2.4em;
  background: repeating-linear-gradient(
    90deg,
    currentColor 0 2px,
    transparent 2px 4px,
    currentColor 4px 5px,
    transparent 5px 8px,
    currentColor 8px 12px,
    transparent 12px 14px,
    currentColor 14px 15px,
    transparent 15px 17px
  );
}
.tear {
  display: flex;
  align-items: center;
  justify-content: center;
  gap: 0.7em;
  position: relative;
  font-weight: 750;
}
.tear span {
  font-size: 1.45em;
  line-height: 1.5;
}
.tear::before,
.tear::after {
  content: '';
  flex: 1;
  border-top: 2px dashed var(--edge);
}
.paper {
  mask:
    radial-gradient(circle at left 9.53em, transparent 0.77em, var(--color-primary) 0.82em)
      intersect,
    radial-gradient(circle at right 9.53em, transparent 0.77em, var(--color-primary) 0.82em);
}
dialog {
  width: min(90vw, 25rem);
  margin: auto;
  padding: 0;
  border: 0;
  border-radius: 1.5em;
  background: transparent;
  font-size: clamp(14px, 2.1dvh, 19px);
  color: var(--color-primary);
}
dialog::backdrop {
  background: color-mix(in srgb, var(--color-primary) 60%, transparent);
  backdrop-filter: blur(5px);
}
.issued .heading button {
  font-size: 1.8em;
  width: 2em;
  border: 0;
  color: inherit;
  background: transparent;
  cursor: pointer;
}
.arrival {
  padding: 1.6em;
  text-align: center;
}
.arrival strong {
  display: block;
  font-size: 3.8em;
  font-weight: 850;
  letter-spacing: -0.06em;
  line-height: 1.4;
}
.arrival .barcode {
  margin: 1em auto 0;
  width: 80%;
  height: 2em;
}
.actions {
  padding: 1em;
  gap: 0.6em;
  border-top: 1px solid var(--color-border);
}
.actions > * {
  flex: 1;
  text-align: center;
  border-radius: var(--radius-pill);
  padding: 0.8em 0.2em;
  font-size: 0.9em;
  font-weight: 700;
  line-height: 1.5;
}
.actions button {
  background: transparent;
  border: 1px solid var(--color-border-hover);
  cursor: pointer;
  color: inherit;
}
.actions a {
  color: var(--paper);
  background: var(--color-primary);
}
@media (max-width: 540px) {
  .preview .barcode {
    display: none;
  }
  .preview .stub b {
    font-size: 1.55em;
  }
}
@media (prefers-reduced-motion: no-preference) {
  .preview {
    transition: translate 0.22s ease;
  }
  .preview:is(:hover, :focus-visible) {
    translate: 0 -0.4em;
  }
  .ticket-dock:has(dialog[open]) .preview {
    translate: 0 110%;
    transition-duration: 0.28s;
  }
  dialog[open] {
    animation: issue 0.62s cubic-bezier(0.22, 0.8, 0.26, 1);
  }
  dialog[open]::backdrop {
    animation: dim 0.55s ease;
  }
  .arrival strong {
    animation: stamp 0.28s ease-out;
  }
  @keyframes issue {
    0%,
    32% {
      transform: translateY(105dvh) rotate(-5deg);
    }
    86% {
      transform: translateY(-0.7em) rotate(1deg);
    }
  }
  @keyframes dim {
    from {
      opacity: 0;
    }
  }
  @keyframes stamp {
    from {
      opacity: 0;
      transform: scale(1.15) rotate(-3deg);
    }
  }
}
</style>
