<script setup>
import { computed } from 'vue'
const props = defineProps({ sheet: Object, folded: Boolean, reader: Boolean })
defineEmits(['failed'])
const highlights = computed(() => props.sheet.stops.slice(0, 6))
function period(time) {
  const hour = Number(time?.split(':')[0])
  return !Number.isFinite(hour) ? '방문' : hour < 12 ? '오전' : hour < 18 ? '오후' : '저녁'
}
</script>
<template>
  <span class="leaflet">
    <span class="paper" :class="{ folded, reader }">
      <span class="mast"
        ><b>어디갈래　✳　LOCAL TRIP</b><span>{{ sheet.date }}　/　DAY {{ sheet.day }}</span></span
      >
      <span class="top">
        <span class="intro">
          <span class="edition">{{ sheet.region }}　·　DAY {{ sheet.day }}</span>
          <strong>{{ sheet.title }}</strong>
          <span class="blurb">{{
            sheet.stops.length
              ? sheet.stops[0].name + '에서 시작하는 ' + sheet.region + '의 하루.'
              : '발길 닿는 대로, 여유롭게 걷는 하루.'
          }}</span>
          <span class="dates">{{ sheet.period }}　·　{{ sheet.people }}명</span>
          <svg viewBox="0 0 220 70" fill="none" aria-hidden="true">
            <g stroke="currentColor" stroke-width="1.3" stroke-linecap="round">
              <path d="M11 59q38 -3 78 0t81 -1M66 17q4 -4 8 1 4 -5 8 -3M85 10q3 -3 6 1 3 -4 6 -3" />
              <circle cx="132" cy="19" r="11" fill="var(--sky)" stroke="none" />
              <path
                fill="color-mix(in srgb, var(--color-primary) 18%, var(--sky))"
                d="M28 50Q10 47 25 20Q32 5 39 30T28 50Z"
              />
              <path
                fill="color-mix(in srgb, var(--color-primary) 40%, var(--sky))"
                d="M49 13L37 34h5l-9 13h30l-9 -14h6Z"
              />
              <path d="M29 58V32m20 27V36m-5 3 5 5" />
              <path
                fill="color-mix(in srgb, var(--sky) 72%, var(--paper))"
                d="M70 58V38l14 -14h30l13 15v19Z"
              />
              <path
                fill="color-mix(in srgb, var(--color-primary) 68%, var(--sky))"
                d="M65 40l17 -18h33l16 18H99L83 26 70 40Z"
              />
              <path
                d="M98 40v18m-18 0V44h7v14m21 -14h10v7h-10Z"
                fill="color-mix(in srgb, var(--color-primary) 24%, var(--sky))"
              />
              <path d="M148 57q-1 -11 5 -17m-5 16q0 -8 -9 -9m23 11 5 -9" />
              <g fill="color-mix(in srgb, var(--color-primary) 58%, var(--sky))" stroke="none">
                <circle cx="154" cy="38" r="4" />
                <circle cx="138" cy="46" r="3" />
                <circle cx="168" cy="48" r="3" />
              </g>
            </g>
          </svg>
        </span>
        <span class="route">
          <b
            >오늘의 동선 <small>{{ sheet.stops.length }}곳</small></b
          >
          <span class="row" v-for="s in sheet.stops.slice(0, 6)" :key="s.order"
            ><time>{{ s.arrival }}</time
            ><i></i><span>{{ s.name }}</span
            ><small>{{ s.stay }}분</small></span
          >
          <small v-if="sheet.stops.length > 6">외 {{ sheet.stops.length - 6 }}곳</small>
          <span v-if="!sheet.stops.length">자유 일정</span>
        </span>
      </span>
      <span
        class="grid"
        :class="{ compact: highlights.length > 3, four: highlights.length === 4 }"
        v-if="highlights.length"
      >
        <span v-for="s in highlights" :key="s.order" class="story">
          <span class="rule"
            ><b>{{ s.category || period(s.arrival) }} · {{ s.arrival }}</b></span
          >
          <strong>{{ s.name }}</strong>
          <span class="desc" :title="s.address">{{
            s.address || sheet.region + ' · 체류 ' + s.stay + '분'
          }}</span>
          <img v-if="s.src" :src="s.src" alt="" @error="$emit('failed', s.src)" />
          <span
            v-else
            class="stamp"
            :class="{ food: /음식|식당|카페/.test(s.category) }"
            aria-hidden="true"
          ></span>
        </span>
      </span>
      <span v-else class="free">✳　오늘은 자유 일정이에요　✳</span>
    </span>
  </span>
</template>
<style scoped>
.leaflet {
  display: block;
  container-type: inline-size;
  width: 100%;
  font-family: 'Pretendard', sans-serif !important;
}
.paper {
  display: grid;
  position: relative;
  aspect-ratio: 1.34;
  grid-template-rows: 8% 50% 42%;
  padding: 2% 4% 3%;
  color: var(--color-primary);
  background: var(--grain), var(--stock);
  border: 1px solid var(--shade);
  font:
    500 1.88cqi/1.5 'Pretendard',
    sans-serif;
  text-align: left;
}
.mast,
.row,
.route > b,
.rule {
  display: flex;
  align-items: center;
  justify-content: space-between;
}
.mast,
.edition,
.dates,
time,
small {
  font-family: 'Pretendard', sans-serif;
}
.mast {
  letter-spacing: 0.06em;
  border-bottom: 1px solid currentColor;
  font-size: 1.65cqi;
}
.top {
  display: grid;
  grid-template-columns: 48% 48%;
  gap: 4%;
  padding: 3% 0;
  min-height: 0;
}
.intro,
.route,
.story {
  display: flex;
  flex-direction: column;
  min-width: 0;
  min-height: 0;
}
.intro {
  position: relative;
  align-items: start;
}
.edition {
  letter-spacing: 0.12em;
  font-weight: 700;
}
.intro strong {
  font:
    800 3.95cqi/1.23 'Pretendard',
    sans-serif;
  letter-spacing: -0.05em;
  margin: 1cqi 0;
  text-wrap: balance;
}
.blurb,
.dates,
.desc,
.row {
  color: var(--color-text);
}
.dates {
  font-size: 1.68cqi;
  margin-top: 0.65cqi;
}
.intro svg {
  min-height: 0;
  flex: 1;
  max-width: 80%;
  margin-top: 0.4cqi;
}
.route {
  gap: 0.35cqi;
}
.route > b {
  letter-spacing: 0.12em;
  font-size: 2.1cqi;
  margin-bottom: 0.4cqi;
}
.row {
  gap: 1.4cqi;
  border-bottom: 1px dotted var(--shade);
  flex: 1;
  max-height: 4.4cqi;
  font-size: 2cqi;
}
.row span,
.story strong,
.desc,
.dates {
  white-space: nowrap;
  overflow: hidden;
  text-overflow: ellipsis;
  max-width: 100%;
}
.row span {
  flex: 1;
}
time,
.row small {
  color: var(--color-primary);
}
.row i {
  width: 0.95cqi;
  height: 0.95cqi;
  border-radius: 50%;
  background: var(--accent);
}
.row:nth-child(3n + 1),
.story:nth-child(2) {
  --accent: color-mix(in srgb, var(--color-primary) 76%, var(--sky));
}
.row:nth-child(3n + 2),
.story:nth-child(3) {
  --accent: color-mix(in srgb, var(--color-primary) 54%, var(--sky));
}
.grid {
  display: flex;
  gap: 5%;
  justify-content: center;
  padding-top: 1.2cqi;
  min-height: 0;
}
.story {
  width: 30%;
  text-align: center;
  gap: 0.6cqi;
}
.rule {
  gap: 1cqi;
  color: var(--accent);
}
.rule:before,
.rule:after {
  content: '';
  height: 1px;
  background: currentColor;
  opacity: 0.6;
  flex: 1;
}
.rule b {
  border-radius: 9em;
  padding: 0.1cqi 1.4cqi;
  color: var(--paper);
  background: var(--accent);
  font-size: 1.65cqi;
}
.story strong {
  font:
    700 2.25cqi/1.55 'Pretendard',
    sans-serif;
  letter-spacing: 0.02em;
}
.desc {
  font-size: 1.7cqi;
}
.story img,
.stamp {
  width: 100%;
  height: 0;
  flex: 1;
  min-height: 0;
  object-fit: cover;
  filter: saturate(0.82);
  margin-top: 0.7cqi;
}
.stamp,
.free {
  display: grid;
  place-content: center;
  color: var(--accent);
  background: color-mix(in srgb, var(--accent) 7%, transparent);
}
.stamp span {
  font-size: 5cqi;
}
.paper {
  --accent: var(--color-primary);
}
.intro strong,
.blurb {
  display: -webkit-box;
  -webkit-box-orient: vertical;
  -webkit-line-clamp: 2;
  overflow: hidden;
}
@media screen {
  .paper.folded::after {
    content: '';
    position: absolute;
    inset: 0;
    pointer-events: none;
    background: linear-gradient(
      90deg,
      transparent 30%,
      color-mix(in srgb, var(--sky) 18%, transparent) 33.2%,
      color-mix(in srgb, var(--color-primary) 12%, transparent) 33.4%,
      transparent 37%,
      transparent 63%,
      color-mix(in srgb, var(--color-primary) 12%, transparent) 66.5%,
      color-mix(in srgb, var(--sky) 22%, transparent) 66.8%,
      transparent 70%
    );
  }
}
@media print {
  .paper {
    print-color-adjust: exact;
  }
}

.paper small {
  font-size: 0.86em;
}
@media screen and (max-width: 650px) and (orientation: portrait) {
  .paper.reader {
    height: 100cqh;
    aspect-ratio: auto;
    grid-template-rows: 6% 44% 50%;
    font-size: min(3.2cqi, 2.2cqh);
  }
  .reader .mast,
  .reader .dates {
    font-size: 0.8em;
  }
  .reader .top {
    grid-template-columns: 1fr;
    grid-template-rows: 40% 60%;
    gap: 0;
  }
  .reader .intro {
    padding-right: 25%;
  }
  .reader .intro svg {
    position: absolute;
    width: 25%;
    right: 0;
    top: 15%;
  }
  .reader .intro strong {
    font-size: 1.45em;
  }
  .reader .blurb {
    display: none;
  }
  .reader .route > b,
  .reader .row {
    font-size: 1em;
  }
  .reader .row {
    max-height: 4cqh;
  }
  .reader .grid {
    flex-direction: column;
    gap: 3%;
    justify-content: start;
  }
  .reader .story {
    width: 100%;
    height: 31%;
    display: grid;
    grid-template-columns: 59% 39%;
    grid-template-rows: repeat(3, minmax(0, 1fr));
    gap: 0 2%;
    align-items: center;
  }
  .reader .rule b,
  .reader .desc {
    font-size: 0.9em;
  }
  .reader .story strong {
    font-size: 1.15em;
  }
  .reader .story img,
  .reader .stamp {
    grid-area: 1 / 2 / 4 / 3;
    height: 100%;
    margin: 0;
  }
}

.rule b {
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
  max-width: 100%;
}
.stamp {
  background:
    var(--souvenir) center/contain no-repeat,
    var(--tint);
}
.stamp.food {
  background-image: var(--cafe);
}
.grid.compact {
  display: grid;
  grid-template-columns: repeat(3, minmax(0, 1fr));
  grid-template-rows: repeat(2, minmax(0, 1fr));
  gap: 1.3cqi 2cqi;
}
.grid.four {
  grid-template-columns: repeat(2, minmax(0, 1fr));
}
.compact .story {
  display: grid;
  width: 100%;
  height: 100%;
  grid-template-columns: 34% minmax(0, 1fr);
  grid-template-rows: repeat(3, minmax(0, 1fr));
  gap: 0 1.2cqi;
  text-align: left;
  align-items: center;
}
.compact .story :is(img, .stamp) {
  grid-area: 1/1/4/2;
  height: 100%;
  margin: 0;
}
.compact .rule:before {
  display: none;
}
.compact .story strong {
  font-size: 2cqi;
}
.compact:not(.four) .story strong {
  font-size: 1.75cqi;
}
@media screen and (max-width: 650px) and (orientation: portrait) {
  .reader .grid.compact {
    grid-template-columns: repeat(2, minmax(0, 1fr));
    grid-template-rows: repeat(3, minmax(0, 1fr));
  }
  .reader .grid.four {
    grid-template-rows: repeat(2, minmax(0, 1fr));
  }
  .reader .compact .story {
    grid-template-columns: minmax(0, 1fr);
    grid-template-rows: minmax(0, 1fr) auto auto auto;
    gap: 0;
    text-align: center;
  }
  .reader .compact .story :is(img, .stamp) {
    grid-area: 1/1/2/2;
  }
  .reader .compact .rule {
    justify-content: center;
    margin-top: 0.35cqh;
  }
  .reader .compact .rule:before {
    display: block;
  }
  .reader .compact .story strong {
    font-size: 1em;
  }
  .reader .compact .desc,
  .reader .compact .rule b {
    font-size: 0.85em;
  }
}
</style>
