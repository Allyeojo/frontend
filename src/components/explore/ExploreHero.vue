<template>
  <section class="discovery-home" :class="{ landing: !results }" aria-labelledby="discovery-title">
    <section class="hero" aria-label="여행지 검색">
      <div class="window-view" aria-hidden="true">
        <div class="scenery">
          <img src="@/assets/images/backgroundimg1.webp" alt="" fetchpriority="high" />
          <img loading="lazy" src="@/assets/images/backgroundimg2.webp" alt="" />
          <img loading="lazy" src="@/assets/images/backgroundimg3.webp" alt="" />
          <img class="loop-start" loading="lazy" src="@/assets/images/backgroundimg1.webp" alt="" />
        </div>
      </div>
      <div class="hero-copy">
        <h1 id="discovery-title">어디갈래?</h1>
        <p>함께 갈 곳을 찾고, 여행 날짜별로 코스를 짜 보세요.</p>
      </div>

      <form class="search-bar" role="search" @submit.prevent="search()">
        <label>
          <span>어디로</span>
          <select v-model="draftRegion" aria-label="여행 지역">
            <option value="">전국</option>
            <option v-for="region in trip.regions" :key="region.id" :value="region.id">
              {{ region.label }}
            </option>
          </select>
        </label>
        <label>
          <span>키워드</span>
          <input
            v-model.trim="keyword"
            type="search"
            maxlength="100"
            placeholder="장소명 또는 키워드"
          />
        </label>
        <BaseButton type="submit">
          <TravelIcon name="검색" />
          여행지 탐색
        </BaseButton>
      </form>

      <nav class="tags" aria-label="추천 여행 검색">
        <button v-for="tag in tags" :key="tag.label" type="button" @click="search(tag.query)">
          #{{ tag.label }}
        </button>
      </nav>
    </section>
    <!-- <button class="draw-card" type="button" aria-haspopup="dialog" @click="pickRandom">
      <span class="dice" aria-hidden="true">🎲</span>
      <span
        ><strong>오늘 어디갈래? 랜덤 여행지 뽑기</strong>
        <small>고민 없이 떠나는 우연한 여행, AI가 추천하는 오늘의 발견</small></span
      >
      <span class="arrow" aria-hidden="true">↗</span>
    </button> -->
    <BaseModal v-model="drawOpen" :title="randomPlace?.name || '오늘의 랜덤 여행지'">
      <p v-if="randomLoading" role="status">여행지를 뽑고 있어요…</p>
      <div v-else-if="randomError" role="alert">
        {{ randomError }} <BaseButton variant="secondary" @click="pickRandom">다시 시도</BaseButton>
      </div>
      <template v-else-if="randomPlace">
        <PlaceThumbnail class="draw-photo" :place="randomPlace" />
        <p class="locality">
          {{ trip.regionById(randomPlace.region).label }} · {{ randomPlace.category }}
        </p>
        <p>{{ randomPlace.reason }}</p>
        <div class="draw-actions">
          <BaseButton variant="secondary" @click="go(randomPlace)"
            >여기로 가기(상세 보기)</BaseButton
          >
          <BaseButton @click="plan(randomPlace)">이곳으로 추천 코스 짜기</BaseButton>
        </div>
      </template>
    </BaseModal>
    <section v-if="results" class="discoveries" aria-labelledby="discoveries-title">
      <h2 id="discoveries-title">검색 결과</h2>

      <DestinationResults
        :count="destinations.length"
        :status="status"
        :error="error"
        @retry="reload"
      >
        <div class="cards">
          <DestinationCard
            v-for="place in destinations"
            :key="place.id"
            :place="place"
            @select="go"
          />
        </div>
      </DestinationResults>

      <nav v-if="results && (page > 1 || hasNext)" class="pages" aria-label="검색 결과 페이지">
        <button :disabled="page === 1" type="button" @click="page--">이전</button>
        <span>{{ page }}페이지</span>
        <button :disabled="!hasNext" type="button" @click="page++">다음</button>
      </nav>
    </section>
    <CityTicket v-if="!results" />
  </section>
</template>

<script setup>
import { computed, onBeforeUnmount, ref, watch } from 'vue'
import { useRoute, useRouter } from 'vue-router'
import { useTrip } from '@/stores/trip'
import { useDestinations } from '@/composables/useDestinations'
import { travelApi } from '@/services/travelApi'
import BaseModal from '@/components/common/BaseModal.vue'
import BaseButton from '@/components/common/BaseButton.vue'
import PlaceThumbnail from '@/components/trip/PlaceThumbnail.vue'
import DestinationCard from './DestinationCard.vue'
import DestinationResults from './DestinationResults.vue'
import CityTicket from './CityTicket.vue'
import TravelIcon from './TravelIcon.vue'

const route = useRoute(),
  router = useRouter(),
  trip = useTrip()

const tags = [
  { label: '서울 근교 당일치기', query: { region: 'gyeonggi', type: '여행코스' } },
  { label: '제주 바다뷰', query: { region: 'jeju', keyword: '해변' } },
  { label: '부산 야경', query: { region: 'busan', keyword: '야경' } },
  { label: '강릉 카페투어', query: { region: 'gangwon', district: '1', keyword: '카페' } },
]

let drawController

const draftRegion = ref(''),
  keyword = ref(''),
  drawOpen = ref(false),
  randomPlace = ref(null),
  randomLoading = ref(false),
  randomError = ref('')

const results = computed(() => route.query.view === 'results')
const region = computed(() => ({
  id: results.value ? route.query.region || '' : '',
}))
const category = computed(() => (results.value ? route.query.type || '전체' : '관광지'))
const filters = computed(() => ({
  sort: 'photo',
  district: results.value ? route.query.district : undefined,
  keyword: results.value ? route.query.keyword : undefined,
}))

const { destinations, status, error, reload, page, hasNext } = useDestinations(
  region,
  category,
  filters,
)

watch(
  () => route.fullPath,
  () => {
    draftRegion.value = route.query.region || ''
    keyword.value = route.query.keyword || ''
    drawOpen.value = false
  },
  { immediate: true },
)

watch(drawOpen, (open) => {
  if (!open) drawController?.abort()
})
onBeforeUnmount(() => drawController?.abort())

function navigate(query) {
  return router.push({
    name: 'explore',
    query: {
      region: query.region || undefined,
      district: query.district || undefined,
      keyword: query.keyword || undefined,
      type: query.type || undefined,
      tripId: route.query.tripId,
    },
  })
}

function search(
  query = { region: draftRegion.value || undefined, keyword: keyword.value || undefined },
) {
  navigate(query)
}

async function pickRandom() {
  drawController?.abort()
  const controller = (drawController = new AbortController())
  drawOpen.value = true
  randomLoading.value = true
  randomError.value = ''
  randomPlace.value = null
  try {
    const result = await travelApi.searchPlaces(
      draftRegion.value || null,
      '관광지',
      1,
      controller.signal,
      { sort: 'photo' },
    )
    if (controller.signal.aborted) return
    if (!result.places.length) throw new Error('이 지역에서 추천할 여행지를 찾지 못했어요.')
    const places = trip.remember(result.places)
    randomPlace.value = places[Math.floor(Math.random() * places.length)]
  } catch (failure) {
    if (!controller.signal.aborted) randomError.value = failure.message
  } finally {
    if (!controller.signal.aborted) randomLoading.value = false
  }
}

function go(place) {
  router.push({
    name: 'explore',
    query: {
      view: 'map',
      region: place.region,
      keyword: place.name,
      place: place.id,
      tripId: route.query.tripId,
    },
  })
}

function plan(place) {
  router.push({
    name: 'planner',
    query: { region: place.region, anchor: place.id, tripId: route.query.tripId },
  })
}
</script>

<style scoped>
.discovery-home {
  padding: clamp(0.6rem, 2vw, 2rem) clamp(0.6rem, 3vw, 3rem) 0;
}
.hero {
  --rim: clamp(14px, 2.5vw, 38px);
  --curve: clamp(60px, 13vw, 210px);
  position: relative;
  isolation: isolate;
  display: grid;
  grid-template-columns: minmax(0, 1fr);
  justify-items: center;
  align-content: end;
  min-height: clamp(530px, 72svh, 820px);
  padding: calc(var(--rim) + 5rem) max(7%, var(--rim)) calc(var(--rim) + 4rem);
  border-radius: var(--curve);
  background: linear-gradient(
    160deg,
    var(--color-text),
    var(--color-primary) 45%,
    var(--ink-muted)
  );
  box-shadow:
    inset 0 2px 6px var(--color-border-hover),
    inset 0 -10px 24px var(--color-primary),
    var(--lift);
}
.hero::before,
.window-view,
.window-view::after {
  position: absolute;
  content: '';
  pointer-events: none;
}
.hero::before {
  inset: calc(var(--rim) * 0.45);
  border-radius: calc(var(--curve) - var(--rim) * 0.45);
  background: linear-gradient(
    var(--color-primary),
    var(--ink-muted) 45%,
    var(--color-border-hover)
  );
  box-shadow:
    0 -1px 1px var(--ink-muted),
    inset 0 2px 6px var(--color-primary),
    0 2px 3px var(--color-primary);
  z-index: -2;
}
.window-view {
  inset: var(--rim);
  border-radius: calc(var(--curve) - var(--rim));
  overflow: hidden;
  background: var(--color-primary);
  z-index: -1;
}
.window-view img {
  position: absolute;
  inset: 0;
  width: 100%;
  height: 100%;
  object-fit: cover;
  opacity: 0;
}
.window-view img:first-child {
  opacity: 1;
}
.window-view::after {
  inset: 0;
  border-radius: inherit;
  background: linear-gradient(
    transparent 8%,
    color-mix(in srgb, var(--color-primary) 58%, transparent) 56%,
    var(--color-primary)
  );
  box-shadow:
    inset 0 10px 28px var(--color-primary),
    inset 0 -2px 5px var(--sky);
}
.loop-start {
  display: none;
}
@media (width > 700px) and (prefers-reduced-motion: no-preference) {
  .scenery {
    display: flex;
    height: 100%;
    animation: rail-view 66s linear infinite;
  }
  .scenery img {
    position: static;
    display: block;
    flex: 0 0 135%;
    min-width: 0;
    max-inline-size: none;
    opacity: 1;
    margin-left: -25%;
    mask-image: linear-gradient(to right, transparent, var(--color-primary) 18.5%);
  }
  /* Each view advances 135% minus the 25% overlap. The fourth repeats the first. */
  @keyframes rail-view {
    to {
      transform: translateX(-330%);
    }
  }
  .window-view::before {
    content: '';
    position: absolute;
    inset: 0;
    z-index: 1;
    background: linear-gradient(
      92deg,
      transparent 46%,
      var(--color-primary) 49% 51%,
      transparent 54%
    );
    opacity: 0.22;
    animation: passing-post 9s linear infinite;
  }
  @keyframes passing-post {
    0%,
    78% {
      transform: translateX(60%);
    }
    100% {
      transform: translateX(-60%);
    }
  }
}
@media (max-width: 700px) and (prefers-reduced-motion: no-preference) {
  .window-view img {
    animation: flyby 21s linear infinite;
  }
  .window-view img:first-child {
    animation-delay: -1.5s;
  }
  .window-view img:nth-child(2) {
    animation-delay: 5.5s;
  }
  .window-view img:nth-child(3) {
    animation-delay: 12.5s;
  }
  @keyframes flyby {
    0% {
      opacity: 0;
      transform: scale(1);
    }
    7%,
    33.34% {
      opacity: 1;
    }
    41%,
    100% {
      opacity: 0;
      transform: scale(1.045);
    }
  }
}
.hero-copy {
  text-align: center;
  color: var(--color-on-brand);
  text-shadow: 0 2px 12px var(--color-primary);
  margin-bottom: 1.6rem;
  word-break: keep-all;
}

.hero-copy h1 {
  font-family: 'AvieSehyun', sans-serif;
}
#discovery-title {
  color: inherit;
  font-size: clamp(2.5rem, 5vw, 4.6rem);
  line-height: 1.2;
  letter-spacing: -0.065em;
}
.hero-copy p {
  margin-top: 0.5rem;
  font-weight: 600;
  font-size: clamp(0.9rem, 1.5vw, 1.15rem);
}
/* Keep only the landing page within the viewport. */
:global(#app:has(.discovery-home.landing)) {
  display: grid;
  grid-template-rows: auto minmax(0, 1fr);
  height: 100dvh;
  overflow: clip;
}
.landing {
  display: grid;
  height: 100%;
  grid-template-rows: minmax(0, 1fr) clamp(156px, 24dvh, 258px);
  overflow: clip;
}
.landing .hero {
  min-height: 0;
  padding-block: var(--rim);
  align-content: center;
}
@media (max-height: 680px) {
  .landing {
    padding-top: 0.4rem;
    grid-template-rows: minmax(0, 1fr) 148px;
  }
  .landing .hero-copy {
    margin-bottom: 0.55rem;
  }
  .landing .hero-copy p {
    display: none;
  }
  .landing #discovery-title {
    font-size: 2rem;
  }
}
@media (max-height: 540px) {
  .landing .hero-copy {
    display: none;
  }
  .landing {
    grid-template-rows: minmax(0, 1fr) 116px;
  }
  .landing .hero {
    padding-block: 0.25rem;
  }
}
.search-bar:focus-within {
  outline: 2px solid var(--sky);
  outline-offset: 4px;
}
.search-bar {
  position: relative;
  z-index: 2;
  width: min(900px, 100%);
  display: grid;
  grid-template-columns: 0.78fr 1.45fr auto;
  gap: 0;
  align-items: stretch;
  margin-top: 0;
  padding: 8px;
  border: 1px solid var(--color-border);
  border-radius: 999px;
  background: var(--color-background);
  box-shadow: var(--lift);
}

.search-bar label {
  min-width: 0;
  display: grid;
  gap: 2px;
  padding: 5px 18px;
  text-align: left;
  color: var(--ink-muted);
  font-size: 0.72rem;
  font-weight: 750;
}

.search-bar label + label {
  border-left: 1px solid var(--color-border);
}

.search-bar input,
.search-bar select {
  width: 100%;
  min-width: 0;
  border: 0;
  outline: 0;
  background: transparent;
  color: var(--color-heading);
  font: inherit;
  font-size: 0.94rem;
  font-weight: 550;
}

.search-bar :deep(.button) {
  display: flex;
  align-items: center;
  justify-content: center;
  gap: 7px;
  min-width: 155px;
  border-radius: 999px;
}

.search-bar :deep(.button svg) {
  width: 18px;
  height: 18px;
}

.tags {
  position: relative;
  z-index: 2;
  display: flex;
  justify-content: center;
  gap: 8px;
  flex-wrap: wrap;
  margin-top: 12px;
}

.tags button {
  border: 1px solid var(--color-border);
  border-radius: 999px;
  padding: 7px 13px;
  background: var(--color-background);
  color: var(--color-primary);
  font-size: 0.78rem;
  font-weight: 650;
  backdrop-filter: blur(8px);
  cursor: pointer;
}

.draw-card {
  position: relative;
  display: flex;
  align-items: center;
  gap: 16px;
  width: min(720px, calc(100% - 32px));
  margin: -46px auto 0;
  padding: 20px clamp(16px, 3vw, 30px);
  min-height: 92px;
  border: 1px solid var(--color-border);
  border-top-color: var(--color-background);
  border-radius: 22px;
  text-align: left;
  color: var(--color-heading);
  background: var(--paper);
  backdrop-filter: blur(18px);
  box-shadow: var(--rest);
  cursor: pointer;
}
.draw-card:hover {
  box-shadow: var(--lift);
}
.draw-card strong,
.draw-card small {
  display: block;
}
.draw-card strong {
  font-size: clamp(1rem, 2vw, 1.3rem);
}
.draw-card small {
  margin-top: 4px;
  color: var(--ink-muted);
}
.dice,
.arrow {
  flex: none;
}
.dice {
  font-size: 1.85rem;
}
.arrow {
  margin-left: auto;
  color: var(--color-primary);
  font-size: 1.5rem;
}
.draw-photo {
  height: 180px;
  border-radius: 14px;
}
.locality {
  color: var(--ink-muted);
  font-weight: 650;
  margin: 12px 0 5px;
}
.draw-actions {
  display: flex;
  flex-wrap: wrap;
  gap: 8px;
  margin-top: 18px;
}
.discoveries {
  max-width: 1220px;
  margin: 0 auto;
  padding: clamp(52px, 7vw, 88px) 20px 96px;
  background: var(--color-background);
}

.cards {
  display: grid;
  grid-template-columns: repeat(4, minmax(0, 1fr));
  gap: 18px;
}

.cards :deep(.destination) {
  overflow: hidden;
  border-color: var(--color-border);
  border-radius: 18px;
  background: var(--color-background);
  box-shadow: 0 10px 28px rgba(45, 37, 88, 0.07);
}

.cards :deep(.thumbnail) {
  border-radius: 14px;
}

.cards :deep(.destination img),
.cards :deep(.placeholder) {
  aspect-ratio: 16 / 10;
}

.cards :deep(.destination > span:last-child) {
  display: block;
  padding: 7px 5px 4px;
}

.pages {
  display: flex;
  justify-content: center;
  align-items: center;
  gap: 12px;
  margin-top: 28px;
}

.pages button {
  border: 1px solid var(--color-border);
  border-radius: 999px;
  padding: 7px 14px;
  background: var(--color-background);
  color: var(--color-primary);
  cursor: pointer;
}

@media (max-width: 900px) {
  .cards {
    grid-template-columns: repeat(3, minmax(0, 1fr));
  }
}

@media (max-width: 700px) {
  .hero {
    padding: 7rem calc(var(--rim) + 0.7rem) 4.8rem;
    min-height: clamp(540px, 75svh, 680px);
  }
  .hero-copy {
    margin-bottom: 1rem;
  }
  .tags {
    display: grid;
    grid-template-columns: repeat(2, minmax(0, 1fr));
    width: 100%;
    max-width: 23rem;
  }
  .tags button {
    padding: 0.45rem 0.15rem;
    font-size: clamp(0.67rem, 3vw, 0.8rem);
    min-height: 36px;
    white-space: nowrap;
  }
  .draw-card {
    padding: 0.85rem;
    gap: 0.6rem;
    word-break: keep-all;
  }
  .draw-card strong {
    font-size: 0.92rem;
  }
  .draw-card small {
    font-size: 0.75rem;
  }
  .discoveries {
    padding-inline: 0;
  }

  .search-bar {
    grid-template-columns: minmax(0, 0.85fr) minmax(0, 1.15fr);
    border-radius: 22px;
    gap: 8px;
  }
  .search-bar :deep(.button) {
    grid-column: 1/-1;
    width: 100%;
    min-height: 42px;
  }
  .search-bar label {
    padding: 5px 4px;
  }
  .cards {
    grid-template-columns: repeat(2, minmax(0, 1fr));
    gap: 12px;
  }
  .discoveries {
    padding: 40px 16px;
  }
}
@media (max-width: 400px) {
  .draw-card {
    gap: 10px;
  }
  .arrow {
    display: none;
  }
  .tags {
    gap: 5px;
  }
  .cards {
    grid-template-columns: 1fr;
  }
}
.search-bar :is(select, input):focus-visible {
  outline: 2px solid var(--color-primary);
  outline-offset: 2px;
}
</style>
