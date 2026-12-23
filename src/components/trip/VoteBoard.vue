<script setup>
import { computed, ref, onBeforeUnmount, watch } from 'vue'
import BaseModal from '@/components/common/BaseModal.vue'
import PageControls from '@/components/common/PageControls.vue'
import DestinationMap from '@/components/explore/DestinationMap.vue'
import PlaceThumbnail from './PlaceThumbnail.vue'

const props = defineProps({
  room: Object,
  rows: Array,
  busy: Boolean,
  active: Boolean,
  canDelete: Function,
  canVote: Function,
  notice: String,
  error: String,
  votingStatus: String,
  voteDeadline: String,
  isOwner: Boolean,
  closeBusy: Boolean,
})
const emit = defineEmits(['vote', 'remove', 'propose', 'close-voting'])
function requestRemoval() {
  open.value = false
  emit('remove', selected.value)
}
const compact = window.matchMedia('(max-width: 860px)')
const mobile = ref(compact.matches),
  open = ref(false),
  mine = ref(false),
  page = ref(1),
  selectedId = ref(null)
function resize() {
  mobile.value = compact.matches
  open.value = false
}
compact.addEventListener('change', resize)
onBeforeUnmount(() => compact.removeEventListener('change', resize))
const closed = computed(() => !!props.room.confirmedIds.length)
const votingClosed = computed(() => props.votingStatus !== 'VOTING')
const deadlineLabel = computed(() =>
  props.voteDeadline
    ? new Intl.DateTimeFormat('ko-KR', {
        month: 'long',
        day: 'numeric',
        hour: 'numeric',
        minute: '2-digit',
      }).format(new Date(props.voteDeadline))
    : '',
)
const turnout = computed(
  () => props.room.participants.filter((p) => p.placeIds?.length ?? p.placeId).length,
)
const percent = (c) => (turnout.value ? Math.round((100 * c.voteCount) / turnout.value) : 0)
const compare = computed(() => turnout.value > 1)
const zoomed = ref(false)
const chosen = computed(() => props.rows.filter((c) => c.myVoted))
const leaders = computed(() =>
  props.rows.filter((c) => c.voteCount && c.voteCount === props.rows[0].voteCount),
)
const ranked = computed(() => {
  let rank = 0
  return props.rows.map((c, i) => {
    if (!i || c.voteCount !== props.rows[i - 1].voteCount) rank = i + 1
    return { ...c, rank }
  })
})
const filtered = computed(() => ranked.value.filter((c) => !mine.value || c.myVoted))
const visible = computed(() => filtered.value.slice((page.value - 1) * 20, page.value * 20))
const selected = computed(
  () => visible.value.find((c) => c.id === selectedId.value) ?? visible.value[0],
)
watch(filtered, (rows) => {
  const index = rows.findIndex((c) => c.id === selectedId.value)
  if (index >= 0) page.value = Math.floor(index / 20) + 1
  else page.value = Math.min(page.value, Math.max(1, Math.ceil(rows.length / 20)))
  if (!rows.length) open.value = false
})
function changePage(n) {
  page.value = n
  selectedId.value = visible.value[0]?.id
}
function filter(value) {
  mine.value = value
  changePage(1)
}
function select(id) {
  const row = ranked.value.find((c) => c.id === id)
  if (!row) return
  if (!row.myVoted) mine.value = false
  selectedId.value = id
  page.value = Math.floor(filtered.value.findIndex((c) => c.id === id) / 20) + 1
  open.value = mobile.value
}
defineExpose({ select })
const valid = (p) => Number.isFinite(p.lat) && Number.isFinite(p.lng)
// Room polling should not recreate markers every five seconds.
const pins = computed((previous) => {
  const next = ranked.value.map((c) => c.place).filter(valid)
  return previous?.length === next.length &&
    next.every(
      (p, i) =>
        p.id === previous[i].id &&
        p.lat === previous[i].lat &&
        p.lng === previous[i].lng &&
        p.name === previous[i].name,
    )
    ? previous
    : next
})
const fitKey = computed(() => JSON.stringify(pins.value.map((p) => [p.id, p.lat, p.lng]).sort()))
const mapSelection = computed(() => pins.value.find((p) => p.id === selected.value?.id))
watch(mapSelection, (place) => {
  if (!place) zoomed.value = false
})
const locationLink = computed(() => {
  const p = selected.value.place
  const query = valid(p) ? p.lat + ',' + p.lng : p.name
  return 'https://www.google.com/maps/search/?api=1&query=' + encodeURIComponent(query)
})
</script>

<template>
  <div class="board">
    <p v-if="error" role="alert">{{ error }}</p>
    <p class="sr" role="status">{{ notice }}</p>
    <div class="stage-grid" :class="{ empty: !selected }">
      <section class="card stage-card" :class="{ simple: !compare }" aria-describedby="vote-rules">
        <div class="between tools">
          <h2>
            {{ closed ? '최종 투표 결과' : '우리의 투표판' }}
            <small>후보 {{ rows.length }}곳</small>
          </h2>
          <button v-if="!closed" class="suggest" :disabled="busy" @click="$emit('propose')">
            ＋ 장소 제안
          </button>
        </div>
        <p class="hint" id="vote-rules">
          <template v-if="!closed"
            >{{
              room.supportsRoomCollaboration
                ? '여러 곳에 한 표씩 투표할 수 있어요.'
                : '한 곳만 선택할 수 있어요.'
            }}
            다시 누르면 취소돼요.</template
          >
          <span v-if="compare"> 지지율은 투표한 사람 기준이에요.</span>
        </p>
        <div v-if="!closed" class="deadline">
          <span>
            {{
              votingClosed
                ? '투표가 종료됐어요. 채팅에서 의논한 뒤 방장이 최종 여행지를 확정해요.'
                : '투표 마감 · ' + deadlineLabel
            }}
          </span>
          <button
            v-if="isOwner && !votingClosed"
            type="button"
            :disabled="closeBusy"
            @click="$emit('close-voting')"
          >
            {{ closeBusy ? '투표 마감 중…' : '지금 투표 종료' }}
          </button>
        </div>
        <div class="between strip">
          <div class="filters">
            <button :aria-pressed="!mine" @click="filter(false)">전체</button>
            <button :aria-pressed="mine" @click="filter(true)">내 선택 {{ chosen.length }}</button>
          </div>
          <div class="stats">
            <span v-if="room.memberCount > 1" class="turnout"
              >{{ turnout }} / {{ room.memberCount }}명 투표</span
            >
            <span v-if="compare && leaders.length > 1" class="tie"
              >공동 1위 · <b>{{ leaders.length }}곳 동률</b></span
            >
          </div>
        </div>
        <p v-if="!visible.length" class="empty-copy">
          {{
            mine
              ? '선택한 장소가 없어요. 전체에서 후보를 확인해 보세요.'
              : '첫 장소를 제안하면 투표가 시작돼요.'
          }}
        </p>
        <template v-else>
          <div class="entry columns">
            <span class="fields">
              <span>{{ compare ? '순위' : '번호' }}</span
              ><span>후보 장소</span> <span v-if="compare">지지율</span><span>득표</span>
            </span>
            <span>내 투표</span>
          </div>
          <TransitionGroup tag="div" name="rank" class="poll-list">
            <article
              class="entry"
              v-for="(c, i) in visible"
              :key="c.id"
              :class="{
                current: c.id === selected.id,
                first: compare && c.rank === 1 && leaders.length === 1,
              }"
            >
              <button class="fields" :aria-pressed="selected.id === c.id" @click="select(c.id)">
                <span class="position" v-if="!compare">{{ (page - 1) * 20 + i + 1 }}</span>
                <span class="position" v-else-if="!c.voteCount">–</span>
                <span class="position" v-else-if="visible[i - 1]?.rank !== c.rank">{{
                  c.rank
                }}</span>
                <span v-else class="tie-mark"
                  ><span class="sr">공동 {{ c.rank }}위</span></span
                >
                <span class="name"
                  >{{ c.place.title }} <small>{{ c.place.category }}</small></span
                >
                <span v-if="compare" class="support"
                  ><span class="meter"><i :style="{ width: percent(c) + '%' }" /></span
                  >{{ percent(c) }}%</span
                >
                <b>{{ c.voteCount }}표</b>
              </button>
              <button
                class="ballot"
                v-if="!closed"
                :aria-pressed="c.myVoted"
                :disabled="busy || votingClosed || !canVote(c)"
                aria-describedby="vote-rules"
                :aria-label="c.place.title + (c.myVoted ? ' 내 선택 · 취소' : ' 투표하기')"
                @click="$emit('vote', c)"
              >
                {{ c.myVoted ? '✓ 선택' : '투표하기' }}
              </button>
              <span v-else>{{ c.myVoted ? '✓ 선택' : '—' }}</span>
            </article>
          </TransitionGroup>
          <PageControls
            v-if="filtered.length > 20"
            :page="page"
            :size="20"
            :total-count="filtered.length"
            :disabled="busy"
            @change="changePage"
          />
        </template>
      </section>
      <component
        v-if="active && selected && (!mobile || open)"
        :is="mobile ? BaseModal : 'aside'"
        v-bind="
          mobile
            ? { sheet: true, modelValue: true, title: '후보 상세' }
            : { class: 'card stage-card side' }
        "
        @update:model-value="open = false"
      >
        <div class="candidate-detail">
          <PlaceThumbnail v-if="selected.place.image" :place="selected.place" class="photo" />
          <div class="copy">
            <div class="between">
              <small
                >{{ selected.place.category }} · {{ selected.voteCount }}표
                <template v-if="compare && selected.voteCount">
                  · {{ selected.rank }}위</template
                ></small
              >
              <button
                v-if="!closed && canDelete(selected)"
                class="remove"
                :disabled="busy"
                @click="requestRemoval"
              >
                후보 삭제
              </button>
            </div>
            <h3>{{ selected.place.title }}</h3>
            <p class="address">
              {{ selected.place.address || selected.place.reason || '주소 정보 없음' }}
            </p>
            <div class="quote">
              <small>{{ selected.proposer.displayName }}님의 제안</small>
            </div>
            <div class="between map-label">
              <b>후보 위치</b>
              <a :href="locationLink" target="_blank" rel="noopener">Google 지도에서 보기 ↗</a>
            </div>
            <div class="map" v-if="pins.length">
              <DestinationMap
                overview
                :places="zoomed && mapSelection ? [mapSelection] : pins"
                :selected="mapSelection"
                :fit-key="zoomed ? selected.id : fitKey"
                @select="select($event.id)"
              />
            </div>
            <div class="between caption" v-if="mapSelection">
              <span><i aria-hidden="true"></i>{{ selected.place.title }}</span>
              <button v-if="pins.length > 1" :aria-pressed="zoomed" @click="zoomed = !zoomed">
                {{ zoomed ? '전체 후보 보기' : '이곳 확대' }}
              </button>
            </div>
            <small v-if="!valid(selected.place)">이 후보는 위치 정보가 없어요.</small>
            <p v-if="mobile && error" role="alert">{{ error }}</p>
            <button
              v-if="!closed"
              class="ballot full"
              :aria-pressed="selected.myVoted"
              :disabled="busy || !canVote(selected)"
              @click="$emit('vote', selected)"
            >
              {{
                selected.myVoted
                  ? '✓ 내 선택 · 투표 취소'
                  : canVote(selected)
                    ? '투표하기'
                    : '기존 투표를 취소해 주세요'
              }}
            </button>
          </div>
        </div>
      </component>
    </div>
  </div>
</template>
<style scoped>
.board,
.candidate-detail {
  color: var(--color-primary);
  font-size: 0.9rem;
  overflow-wrap: anywhere;
  line-height: 1.5;
}
button {
  color: inherit;
  border: 0;
  background: none;
  font: inherit;
  font-weight: 700;
  cursor: pointer;
  padding: 0;
}
button:disabled {
  cursor: default;
  opacity: 0.55;
}
button:hover:enabled {
  filter: brightness(0.94);
}
small,
.address,
.hint,
.columns {
  font-size: 0.79rem;
  color: var(--ink-muted);
}
.between,
.stats,
.filters,
.support {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 8px;
}
.stats {
  font-size: 0.8rem;
  color: var(--ink-muted);
  flex-wrap: wrap;
  justify-content: flex-end;
}
.tie b {
  color: var(--color-primary);
}
.strip {
  padding: 8px 18px 12px;
  flex-wrap: wrap;
}
.simple .fields {
  grid-template-columns: 38px 1fr 48px;
}
.simple .columns .fields > :last-child {
  text-align: right;
}
.tie-mark {
  width: 4px;
  height: 4px;
  justify-self: center;
  background: var(--color-border-hover);
  border-radius: 50%;
}
.meter {
  display: block;
  height: 6px;
  background: var(--color-border);
  border-radius: 6px;
  overflow: hidden;
  flex: 1;
}
.meter i {
  display: block;
  background: var(--color-primary);
  height: 100%;
  border-radius: 6px;
}
.suggest {
  color: var(--color-on-brand);
  background: var(--color-primary);
  padding: 10px 14px;
  border-radius: 10px;
}
.card {
  overflow: hidden;
}
.side {
  position: sticky;
  top: 76px;
}
.tools {
  padding: 14px 18px 6px;
}
h2,
h3 {
  font-weight: 750;
  font-size: 1.16rem;
}
.filters {
  padding: 3px;
  background: var(--cloud);
  border-radius: 10px;
  gap: 2px;
}
.filters button {
  padding: 6px 11px;
  font-size: 0.8rem;
  color: var(--ink-muted);
}
.filters [aria-pressed='true'] {
  color: var(--color-primary);
  background: var(--color-background);
  box-shadow: 0 1px 4px var(--color-border);
  border-radius: 7px;
}
.entry,
.fields {
  display: grid;
  align-items: center;
  gap: 12px;
  text-align: center;
}
.entry {
  grid-template-columns: minmax(0, 1fr) 80px;
  padding: 0 16px 0 10px;
  border-bottom: 1px solid var(--color-border);
}
.fields {
  grid-template-columns: 38px minmax(0, 1.4fr) minmax(90px, 1fr) 42px;
  gap: 8px;
  min-height: 51px;
}
.columns .fields {
  min-height: 32px;
}
.fields > :nth-child(2),
.columns .fields > :nth-child(3) {
  text-align: left;
}
.fields > :last-child {
  text-align: right;
  font-weight: inherit;
}
.fields small {
  margin-left: 6px;
}
.position {
  font-weight: 700;
  color: var(--ink-muted);
}
.first .position {
  border-radius: 50%;
  line-height: 26px;
  width: 26px;
  justify-self: center;
  color: var(--color-on-brand);
  background: var(--color-primary);
}
.first i {
  background: var(--color-primary);
}
article:hover {
  background: var(--cloud);
}
article.current {
  box-shadow: inset 3px 0 var(--color-primary);
  background: var(--sky);
}
.support {
  font-size: 0.77rem;
  color: var(--ink-muted);
  font-weight: 500;
  font-variant-numeric: tabular-nums;
}
.ballot {
  border: 1px solid var(--color-border);
  border-radius: 9px;
  background: var(--color-background);
  font-size: 0.82rem;
  padding: 7px 2px;
}
.ballot.full {
  display: block;
  width: 100%;
  background: var(--color-primary);
  color: var(--color-on-brand);
  padding: 11px;
  margin-top: 14px;
  font-size: 0.94rem;
}
.ballot[aria-pressed='true'] {
  color: var(--color-on-brand);
  background: var(--color-primary);
  border-color: var(--color-primary);
}
.hint {
  padding: 0 18px;
}
.deadline {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 10px;
  margin: 10px 18px 0;
  padding: 8px 10px;
  border-radius: 10px;
  background: var(--cloud);
  color: var(--ink-muted);
  font-size: 0.78rem;
}
.deadline button {
  flex: none;
  border: 0;
  border-radius: var(--radius-pill);
  padding: 7px 10px;
  background: var(--color-primary);
  color: var(--color-on-brand);
  font-weight: 700;
}
.empty-copy {
  text-align: center;
  padding: 42px 14px;
}
.empty {
  grid-template-columns: 1fr;
}
.photo {
  height: 125px;
}
.copy {
  padding: 16px 18px;
}
.quote {
  margin: 12px 0;
  border-left: 3px solid var(--color-border);
  padding-left: 12px;
}
.map-label {
  margin-bottom: 8px;
}
.map-label a {
  font-size: 0.77rem;
  text-decoration: underline;
  text-underline-offset: 3px;
}
.map {
  height: 210px;
  isolation: isolate;
  overflow: hidden;
  border-radius: 10px;
}
.remove {
  padding: 5px 0 5px 8px;
  font-size: 0.77rem;
  color: var(--ink-muted);
  text-decoration: underline;
  text-underline-offset: 3px;
}
.remove:hover {
  color: color-mix(in srgb, var(--stamp-red) 70%, black);
}
.caption {
  font-size: 0.8rem;
  margin-top: 6px;
}
.caption span {
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
}
.caption i {
  display: inline-block;
  width: 10px;
  height: 10px;
  background: var(--color-primary);
  border-radius: 50%;
  margin-right: 6px;
}
.caption button {
  flex: none;
  text-decoration: underline;
  padding: 6px;
}
.sr {
  position: absolute;
  clip-path: inset(50%);
  height: 1px;
  width: 1px;
  overflow: hidden;
}
@media (prefers-reduced-motion: no-preference) {
  .rank-move,
  .meter i {
    transition:
      transform 0.24s,
      width 0.24s;
  }
}
@media (max-width: 1050px) {
  .fields small {
    display: none;
  }
  .entry {
    padding: 0 10px 0 4px;
    gap: 8px;
    grid-template-columns: minmax(0, 1fr) 72px;
  }
  .fields {
    grid-template-columns: 32px minmax(0, 1fr) minmax(80px, 0.85fr) 36px;
  }
}
@media (max-width: 860px) {
  .strip {
    padding: 8px 12px;
  }
  .stats {
    font-size: 0.73rem;
  }
  .hint {
    padding: 0 12px;
  }
  .suggest {
    font-size: 0.8rem;
    padding: 8px 10px;
  }
  .copy {
    padding: 12px 0 0;
  }
  .tools {
    padding: 12px;
  }
}
@media (max-width: 540px) {
  .fields {
    grid-template-columns: 25px minmax(0, 1fr) 17% 31px;
    font-size: 0.81rem;
    gap: 5px;
  }
  .entry {
    grid-template-columns: minmax(0, 1fr) 58px;
    padding: 0 8px 0 4px;
    gap: 6px;
  }
  .support .meter {
    display: none;
  }
  .support {
    justify-content: center;
  }
  .ballot,
  .columns .fields,
  .columns {
    font-size: 0.7rem;
  }
  h2 {
    font-size: 1rem;
  }
  .filters button {
    font-size: 0.74rem;
    padding: 5px 7px;
  }
}
@media (min-width: 861px) and (max-height: 830px) {
  .tools {
    padding-block: 8px;
  }
  .fields {
    min-height: 43px;
  }
  .columns .fields {
    min-height: 27px;
  }
  .photo {
    height: 98px;
  }
  .map {
    height: 180px;
  }
  .copy {
    padding: 10px 14px;
  }
  .quote {
    margin: 8px 0;
  }
}
</style>
