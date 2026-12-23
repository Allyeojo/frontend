<template>
  <div class="explore">
    <h1 class="sr-only">{{ region.label }} 여행지 탐색</h1>
    <header class="filters" @submit.capture="showExplore" @change.capture="showExplore">
      <form class="search" @submit.prevent="applyRegion">
        <select v-model="draft" aria-label="여행 지역" @change="district = ''">
          <option v-for="r in tourismRegions" :key="r.id" :value="r.id">
            {{ r.province }}
          </option>
        </select>
        <select
          v-model="district"
          aria-label="시·군·구"
          :disabled="draft === '0' || districtLoading || !!districtError"
        >
          <option value="">전체 시·군·구</option>
          <option v-for="d in districts" :key="d.code" :value="d.code">{{ d.name }}</option>
        </select>
        <input
          v-model.trim="keyword"
          aria-label="키워드"
          type="search"
          maxlength="100"
          placeholder="장소명 또는 키워드 입력"
        />
        <div class="date-filter">
          <label class="departure">
            <svg
              width="16"
              height="16"
              viewBox="0 0 24 24"
              fill="none"
              stroke="currentColor"
              stroke-width="1.8"
              aria-hidden="true"
            >
              <rect x="3" y="5" width="18" height="16" rx="3" />
              <path d="M3 10h18M8 2v6m8-6v6" />
            </svg>
            출발일
            {{
              (aiMode && route.query.aiStart) ||
              roomDates?.startDate ||
              scheduleDates[0] ||
              '아무 때나'
            }}
            <input
              type="date"
              aria-label="탐색 출발일"
              :value="
                (aiMode && route.query.aiStart) || roomDates?.startDate || scheduleDates[0] || ''
              "
              :disabled="aiMode || !!roomDates?.startDate || schedule?.saving"
              @click="$event.target.showPicker?.()"
              @change="schedule?.setStartDate($event.target.value)"
            />
          </label>
          <button
            v-if="!aiMode && scheduleDates[0] && !roomDates?.startDate"
            type="button"
            aria-label="출발일 초기화"
            @click="schedule?.setStartDate('')"
          >
            ×
          </button>
        </div>
        <button class="search-submit" aria-label="검색"><TravelIcon name="검색" /></button>
      </form>
      <CategoryFilter v-model="category" :types="tourismTypes" @update:model-value="showExplore" />
    </header>
    <div v-if="districtError" class="district-error" role="status">
      {{ districtError }} <button @click="districtRetry++">다시 불러오기</button>
    </div>

    <div class="workspace" :class="{ closed: !panelOpen }">
      <div class="map-stage">
        <DestinationMap
          :places="aiMode ? aiDay?.places || [] : showRoute ? dayPins : visiblePlaces"
          :route-line="aiMode ? !!aiDay?.places.length : showRoute"
          :route-color="aiMode ? aiDayColor : schedule?.color"
          :selected="picked"
          :hovered="hovered"
          :fit-key="aiMode ? aiFitKey : showRoute ? dayKey : fitKey"
          @select="openNearby"
          @hover="hovered = $event"
          @move="moved = $event"
          @center="center = $event"
        />
        <div class="map-tools">
          <button
            v-if="dayPins.length && !aiMode"
            class="map-mode floating"
            @click="browse = !browse"
          >
            {{ showRoute ? '탐색 지도 보기' : 'Day ' + (schedule.index + 1) + ' 동선 보기' }}
          </button>
          <button class="ai-pick floating" aria-label="AI 관광지 추천" @click="startAi">
            <svg width="46" height="38" viewBox="0 0 52 42" aria-hidden="true">
              <g transform="rotate(-10 26 21)">
                <path fill="var(--paper)" d="M2 9 18 4 34 9 50 4V34L34 39 18 34 2 39Z" />
                <path fill="var(--stamp-gold)" opacity=".4" d="M18 4 34 9V39L18 34Z" />
                <path
                  fill="none"
                  stroke="var(--sky)"
                  stroke-width="6"
                  d="M4 24Q13 15 22 26T48 18"
                />
                <path fill="var(--stamp-green)" d="M5 19 10 10 15 19ZM35 31 41 21 47 31Z" />
                <path
                  stroke="var(--color-primary)"
                  stroke-dasharray="2 2"
                  fill="none"
                  stroke-width="1.6"
                  d="M8 31Q14 19 19 26T30 20"
                />
                <path fill="var(--stamp-red)" d="M30 23Q16 7 30 6Q44 7 30 23" />
                <circle cx="30" cy="12" r="2.8" fill="var(--paper)" />
              </g></svg
            >AI <span>관광지</span> 추천
          </button>
        </div>
        <button
          v-if="moved && !showRoute && !aiMode"
          class="area-search floating"
          @click="searchHere"
        >
          ↻ 이 지역에서 다시 검색
        </button>
        <div
          v-if="!showRoute && !picked && !moved && !popular && !aiMode"
          class="overview floating"
        >
          <button v-if="overviewPlace" class="preview-place" @click="select(overviewPlace)">
            <PlaceThumbnail class="preview-thumb" :place="overviewPlace" />
            <span
              ><small>{{ overviewPlace.category }} · 장소 미리보기</small
              ><strong>{{ overviewPlace.name }}</strong></span
            >
            <span aria-hidden="true">›</span>
          </button>
          <div v-else-if="status !== 'loading' && status !== 'idle'" class="region-start">
            <strong>다른 지역 둘러보기</strong>
            <RouterLink
              v-for="r in starterRegions"
              :key="r.id"
              :to="{ name: 'explore', query: { region: r.id, tripId: route.query.tripId } }"
              >{{ r.label }}</RouterLink
            >
          </div>
          <span v-else class="loading-preview" role="status">여행지를 찾고 있어요…</span>
        </div>
        <!-- <footer v-if="tray.places.length" class="tray floating">
          <strong
            >{{ tray.plan.days.length > 1 ? tray.plan.index + 1 + '일차' : '여행 후보' }}
            <em>{{ tray.places.length }}/6</em></strong
          >
          <div v-if="tray.places.length" class="tray-items">
            <button
              v-for="p in tray.places"
              :key="p.id"
              :aria-label="p.name + ' 후보 삭제'"
              @click="tray.remove(p.id)"
            >
              {{ p.name }} ×
            </button>
          </div>
          <button v-if="tray.places.length" class="primary" @click="openPlanner()">
            담은 장소로 일정 추천 ↗
          </button>
        </footer> -->
      </div>
      <button
        class="panel-toggle floating"
        :aria-label="panelOpen ? '목록 접기' : '목록 펼치기'"
        :aria-expanded="panelOpen"
        aria-controls="explore-panel"
        @click="panelOpen = !panelOpen"
      >
        {{ panelOpen ? '‹' : '›' }}
      </button>
      <aside v-show="panelOpen" id="explore-panel" class="explore-panel">
        <PlanPicker
          v-show="popular && !picked"
          ref="schedule"
          :event-details="eventDetails"
          :trip-period="tripPeriod"
          :visit-date="visitDate"
          @message="notifySaved"
          @hover="hovered = $event"
          @select="selectStop"
          @switch="switchSchedule"
          @continue="openPlanner"
        />
        <button v-if="!popular && !picked" class="back-plan" type="button" @click="resetWorkspace">
          ← 내 일정으로 돌아가기
        </button>
        <div v-if="aiMode && aiDays.length" class="ai-day-header">
          <div class="ai-day-heading">
            <strong>{{ aiDays.length }}일 · 총 {{ total }}곳 추천</strong>
            <button type="button" @click="startAi">조건 수정</button>
          </div>
          <div class="ai-tabs" role="group" aria-label="추천 일차 선택">
            <button
              v-for="(day, i) in aiDays"
              :key="day.date"
              type="button"
              :aria-pressed="aiDayIndex === i"
              @click="chooseAiDay(i)"
            >
              Day {{ i + 1 }} <small>{{ day.date.slice(5).replace('-', '/') }}</small>
            </button>
          </div>
          <button class="primary ai-apply" :disabled="!total" type="button" @click="applyAiCourse">
            전체 코스를 내 일정에 적용
          </button>
        </div>
        <div ref="panel" class="results-panel">
          <Transition name="slide" mode="out-in" @after-enter="scrollToResults">
            <section v-if="picked" :key="picked.id" class="detail">
              <button class="back" @click="closeDetail">
                ← {{ popular ? '내 일정' : aiMode ? '추천 코스' : '검색 결과' }}
              </button>
              <PlaceThumbnail class="cover" :place="picked" />
              <small>{{ placeLabel(picked) }}</small>
              <h2>{{ picked.name }}</h2>
              <p>{{ picked.address }}</p>
              <EventPeriodNotice
                v-if="isEvent(picked)"
                class="detail-period"
                :details="eventDetails[picked.id]"
                :trip="tripPeriod"
                :day="visitDate"
              />
              <div class="facts">
                <div>
                  <span><TravelIcon name="운영시간" /> 운영시간</span
                  ><strong>{{
                    (isEvent(picked) ? eventDetails[picked.id]?.hours : hours) || '정보 미제공'
                  }}</strong>
                </div>
                <div>
                  <span><TravelIcon name="날씨" /> 현재 날씨</span
                  ><strong>{{
                    weather === null
                      ? '확인 중…'
                      : weather.available
                        ? weather.temperature + '°C · 강수량 ' + weather.rain + 'mm'
                        : '정보 미제공'
                  }}</strong>
                </div>
              </div>
              <div v-if="isEvent(picked) && eventDetails[picked.id]" class="event-facts">
                <p v-if="eventDetails[picked.id].venue">
                  <strong>행사 장소</strong> {{ eventDetails[picked.id].venue }}
                </p>
                <p v-if="eventDetails[picked.id].fee">
                  <strong>이용 요금</strong> {{ eventDetails[picked.id].fee }}
                </p>
              </div>
              <button
                v-if="!aiMode && !schedule?.contains(picked.source.id)"
                class="primary wide"
                :disabled="schedule?.saving"
                @click="addPlace(picked.source)"
              >
                ＋ 일정에 추가
              </button>
              <button
                v-if="aiMode && aiDay?.places.some((p) => p.id === picked.id)"
                class="primary wide"
                :disabled="schedule?.saving || scheduledIds.has(picked.source.id)"
                @click="addAiPlace(picked)"
              >
                {{ scheduledIds.has(picked.source.id) ? '내 일정에 담김' : '내 일정에 추가' }}
              </button>
              <button class="wide" @click="propose(picked)">방에 제안하기</button>
              <h3>반경 1km 안의 여행지</h3>
              <p v-if="nearStatus" role="status">{{ nearStatus }}</p>
              <button v-for="p in availableNearby" :key="p.id" class="near" @click="openNearby(p)">
                <span>
                  {{ p.name }}
                  <EventPeriodNotice
                    v-if="isEvent(p)"
                    :details="eventDetails[p.id]"
                    :trip="tripPeriod"
                    :day="visitDate"
                  />
                </span>
                <small>{{ Math.round(meters(picked, p)) }}m</small>
              </button>
            </section>
            <section v-else key="list" class="list">
              <div class="trail-label">
                {{
                  popular
                    ? firstStop && nearbyRadius
                      ? firstStop.name + ' 주변 관광지'
                      : popularLabel + ' 인기 여행지'
                    : region.label +
                      ' · ' +
                      (aiMode ? (basic ? '추천 관광지' : 'AI 추천 관광지') : '검색 결과')
                }}
              </div>
              <p v-if="!popular && !aiMode && status === 'ready'" class="search-summary">
                {{ route.query.keyword ? '“' + route.query.keyword + '” · ' : '' }}검색 결과
                {{ total.toLocaleString('ko-KR') }}곳
              </p>
              <p v-if="popular && firstStop && status === 'ready'" class="intro">
                {{
                  nearbyRadius
                    ? '반경 ' + nearbyRadius / 1000 + 'km · 가까운 순'
                    : '주변 5km에 추가할 관광지가 없어 지역 전체로 넓혔어요.'
                }}
              </p>
              <div v-else-if="!popular && !aiMode" class="tools">
                <button :aria-pressed="photos" @click="photos = !photos">사진 있는 곳만</button>
                <select
                  aria-label="검색 결과 정렬"
                  :value="distanceSort || sort"
                  @change="setSort($event.target.value)"
                >
                  <option value="photo">사진 우선순</option>
                  <option value="name">이름순</option>
                  <option value="updated">최근 수정순</option>
                  <option value="center">지도 중심 거리순</option>
                  <option value="first" :disabled="!dayPins.length">첫 후보 거리순</option></select
                ><button
                  v-if="hasFilters || photos || distanceSort || route.query.radius"
                  @click="resetWorkspace"
                >
                  초기화
                </button>
              </div>
              <small v-if="photos || distanceSort"
                >불러온 여행지 중 {{ visiblePlaces.length }}곳</small
              >
              <RouterLink v-if="route.query.tripId" :to="'/trips/' + route.query.tripId"
                >여행방으로 돌아가기</RouterLink
              >
              <div
                v-if="status === 'loading'"
                class="skeleton-list"
                role="status"
                aria-label="여행지를 불러오는 중"
              >
                <p v-if="aiMode" class="intro">
                  여행 기간에 맞춰 관광지와 식사 장소를 찾고 동선을 구성하고 있어요.
                </p>
                <div v-for="n in popular ? 4 : 5" :key="n" class="skeleton-row" aria-hidden="true">
                  <i /><span />
                </div>
              </div>
              <div v-else-if="status === 'error'" class="list-state" role="alert">
                <p>{{ error }}</p>
                <button @click="load()">다시 불러오기</button>
              </div>
              <div v-else-if="status === 'ready' && !total && !aiDay" class="list-state">
                <TravelIcon name="검색" />
                <h3>조건에 맞는 여행지가 없어요</h3>
                <button @click="resetWorkspace">조건 초기화</button>
              </div>
              <template v-else-if="status === 'ready' && aiMode && aiDay">
                <div class="ai-day-summary">
                  <h3>Day {{ aiDayIndex + 1 }} · {{ aiDay.date }}</h3>
                  <p v-if="aiDay.places.length" class="ai-center">
                    <strong>중심 명소 · {{ aiDay.centerName }}</strong>
                  </p>
                  <p v-if="aiDay.places.length">
                    중심 반경 {{ aiDay.radiusKm }}km · {{ aiDay.places.length }}곳 방문 · 예상 종료
                    {{ aiDay.finish }}
                  </p>
                  <p v-if="aiDay.late" class="ai-warning">
                    이동 시간이 길어 늦게 끝나는 일정이에요. 가까운 장소 위주로 조정해 보세요.
                  </p>
                </div>
                <div class="ai-timeline">
                  <div v-for="(item, i) in aiDay.items" :key="i" class="ai-timeline-item">
                    <div
                      v-if="item.travel"
                      class="ai-travel"
                      :class="{ 'ai-warning': item.longTravel }"
                    >
                      ↳ {{ item.travel }}
                    </div>
                    <div class="ai-time">
                      {{ item.start }} – {{ item.end }} <small>· {{ item.stay }}분</small>
                    </div>
                    <article
                      v-if="item.place"
                      :class="{ lit: hovered === item.place.id }"
                      @mouseenter="hovered = item.place.id"
                      @mouseleave="hovered = ''"
                    >
                      <button class="result" @click="select(item.place)">
                        <PlaceThumbnail class="card-image" :place="item.place" />
                        <span class="card-copy">
                          <strong
                            >{{ aiDay.places.findIndex((p) => p.id === item.place.id) + 1 }}.
                            {{ item.place.name }}</strong
                          >
                          <small
                            >{{ placeLabel(item.place) }} · {{ shortLocality(item.place) }}</small
                          >
                          <span class="ai-activity"
                            >{{ item.activity }}{{ item.adjusted ? ' · 방문 시간 조정' : '' }}</span
                          >
                          <span class="address">{{ item.place.address }}</span>
                          <span class="ai-availability" :class="{ 'ai-warning': item.check }"
                            ><TravelIcon name="운영시간" /> {{ item.availability }}</span
                          >
                          <EventPeriodNotice
                            v-if="isEvent(item.place)"
                            :details="eventDetails[item.place.id]"
                            :trip="tripPeriod"
                            :day="visitDate"
                          />
                        </span>
                      </button>
                      <button
                        class="add"
                        :disabled="schedule?.saving || scheduledIds.has(item.place.source.id)"
                        :aria-label="item.place.name + ' ' + aiDay.date + ' 일정에 추가'"
                        @click="addAiPlace(item.place)"
                      >
                        {{ scheduledIds.has(item.place.source.id) ? '담김' : '추가' }}
                      </button>
                    </article>
                  </div>
                </div>
                <p v-if="aiDay.note" class="ai-warning">{{ aiDay.note }}</p>
              </template>
              <template v-else-if="status === 'ready'">
                <div v-if="cached || someCached" role="status" class="list-state">
                  <p>
                    {{
                      cached
                        ? '실시간 검색이 어려워 저장된 여행지를 보여드려요.'
                        : '일부 여행지는 저장된 정보예요.'
                    }}
                  </p>
                  <button @click="load()">실시간 검색 다시 시도</button>
                </div>
                <p v-if="!visiblePlaces.length" class="list-state">
                  {{
                    photos
                      ? '불러온 여행지 중 사진이 있는 곳이 없어요.'
                      : aiMode
                        ? '가까운 추천지를 모두 담았어요.'
                        : '더 담을 수 있는 여행지가 없어요.'
                  }}
                  <button v-if="photos" @click="photos = false">사진 필터 해제</button>
                  <button v-else-if="!hasNext" @click="resetWorkspace">조건 초기화</button>
                </p>
                <article
                  v-for="p in visiblePlaces"
                  :key="p.id"
                  :class="{ lit: hovered === p.id }"
                  @mouseenter="hovered = p.id"
                  @mouseleave="hovered = ''"
                >
                  <button class="result" @click="select(p)">
                    <PlaceThumbnail class="card-image" :place="p" />

                    <span class="card-copy"
                      ><strong>{{ p.name }}</strong
                      ><small
                        >{{ placeLabel(p) }} · {{ shortLocality(p)
                        }}{{ firstStop ? ' · ' + distanceFromFirst(p) : '' }}</small
                      ><span class="address">{{ p.address }}</span>
                      <EventPeriodNotice
                        v-if="isEvent(p)"
                        :details="eventDetails[p.id]"
                        :trip="tripPeriod"
                        :day="visitDate"
                      />
                    </span>
                  </button>
                  <button
                    class="add"
                    :disabled="schedule?.saving || scheduledIds.has(p.source.id)"
                    :aria-label="p.name + ' 일정에 추가'"
                    @click="addPlace(p.source)"
                  >
                    {{ scheduledIds.has(p.source.id) ? '담김' : '추가' }}
                  </button>
                </article>
                <p v-if="moreError" role="alert">{{ moreError }}</p>
                <button
                  v-if="hasNext && !popular"
                  class="load-more"
                  :disabled="loadingMore"
                  @click="load(true)"
                >
                  {{ loadingMore ? '불러오는 중…' : moreError ? '다시 불러오기' : '더보기' }}
                  <small v-if="!popular"
                    >({{ destinations.length.toLocaleString('ko-KR') }} /
                    {{ total.toLocaleString('ko-KR') }})</small
                  >
                </button>
              </template>
            </section>
          </Transition>
        </div>
      </aside>
    </div>
    <div v-if="savedMessage" class="saved-message" role="status">{{ savedMessage }}</div>
    <BaseModal
      sheet
      v-model="aiOpen"
      :title="aiWaiting ? 'AI 코스 추천 중' : 'AI 관광지 추천'"
      :closable="!aiWaiting"
      :wide="aiWaiting"
    >
      <div v-if="aiWaiting" class="ai-waiting" role="status" aria-live="polite">
        <span class="ai-spinner" aria-hidden="true"></span>
        <h3>AI 코스 추천을 만들고 있어요.</h3>
        <p>여행 취향과 이동 시간을 확인하고 있으니 잠시만 기다려 주세요.</p>
      </div>
      <form v-else class="ai-options" @submit.prevent="requestAi">
        <fieldset>
          <legend>여행 일정</legend>
          <div class="ai-date-fields">
            <label
              >출발일<input v-model="aiStartDate" type="date" required @change="adjustAiEnd"
            /></label>
            <label
              >종료일<input
                v-model="aiEndDate"
                type="date"
                :min="aiStartDate"
                :max="aiMaxDate"
                required
            /></label>
          </div>
          <div class="ai-date-fields">
            <label>일정 시작 시간<input v-model="aiStartTime" type="time" required /></label>
            <label>일정 종료 시간<input v-model="aiEndTime" type="time" required /></label>
          </div>
          <small>선택한 시간대는 여행 기간의 매일에 적용돼요.</small>
          <small v-if="!hoursValid" class="ai-warning"
            >일정 시작·종료 시간을 15분 이상으로 설정해 주세요.</small
          >
          <small v-if="aiDuration >= 1 && aiDuration <= 14"
            >{{ aiDuration - 1 }}박 {{ aiDuration }}일 · 날짜별 중심 지역에 맞춰 구성</small
          >
          <small v-else class="ai-warning">여행 기간은 1~14일로 설정해 주세요.</small>
        </fieldset>
        <fieldset v-for="group in groups" :key="group.title">
          <legend>{{ group.title }}</legend>
          <div>
            <button
              type="button"
              v-for="item in group.options"
              :key="item"
              :aria-pressed="group.choice === item"
              @click="group.choice = item"
            >
              {{ item }}
            </button>
          </div>
          <small v-if="group.title === '일정은 얼마나 채울까요?'">{{
            densityDescriptions[group.choice]
          }}</small>
        </fieldset>
        <fieldset>
          <legend>어떻게 이동하세요?</legend>
          <div>
            <button type="button" :aria-pressed="transport === 'walk'" @click="transport = 'walk'">
              뚜벅이 · 도보 중심
            </button>
            <button type="button" :aria-pressed="transport === 'car'" @click="transport = 'car'">
              자차
            </button>
          </div>
          <small>{{
            transport === 'walk'
              ? '중심 명소 반경 1.5km 안에서 도보 동선을 구성해요. 권역까지 이동은 별도예요.'
              : '하루 중심 명소 기준 직선거리 4km 안에서 차량 동선을 구성해요.'
          }}</small>
        </fieldset>
        <label
          >여행 지역<select v-model="aiRegion" required>
            <option v-for="r in tourismRegions.slice(1)" :key="r.id" :value="regionId(r.id)">
              {{ r.province }}
            </option>
          </select></label
        >
        <label
          >여행 취향 (선택)<input
            v-model.trim="preference"
            maxlength="240"
            placeholder="예: 조용한 산책길과 바다 전망"
        /></label>
        <button class="primary" :disabled="aiDuration < 1 || aiDuration > 14 || !hoursValid">
          {{
            aiDuration >= 1 && aiDuration <= 14
              ? aiDuration + '일 추천 코스 만들기'
              : '여행 날짜를 확인해 주세요'
          }}
        </button>
      </form>
    </BaseModal>
  </div>
</template>
<script setup>
import { computed, ref, watch, onMounted, onBeforeUnmount } from 'vue'
import { useRoute, useRouter } from 'vue-router'
import BaseModal from '@/components/common/BaseModal.vue'
import { googlePlaces } from '@/services/googlePlaces'
import PlanPicker from './PlanPicker.vue'
import EventPeriodNotice from './EventPeriodNotice.vue'
import { isEvent } from './eventPeriod'
import { dateAt } from './dayRoute'
import { popularPlaces, aiPlaces } from './exploreSuggestions'
import { densityDescriptions, tripDays, validTravelHours } from './aiItinerary'
import TravelIcon from '@/components/explore/TravelIcon.vue'
import { travelApi } from '@/services/travelApi'
import CategoryFilter from '@/components/explore/CategoryFilter.vue'
import PlaceThumbnail from '@/components/trip/PlaceThumbnail.vue'
import { useExploreTray, meters } from '@/stores/exploreTray'
import DestinationMap from '@/components/explore/DestinationMap.vue'
import {
  tourismRegions,
  tourismTypes,
  areaFromRegion,
  typeCode,
  searchAttractions,
  mapAttractions,
  regionCodes,
} from '@/services/attractionAdapter'
import { useProposalStore } from '@/stores/proposal'
const route = useRoute(),
  router = useRouter(),
  proposal = useProposalStore()
let resumingProposal = route.hash === '#proposal'
const draft = ref('0'),
  destinations = ref([]),
  total = ref(0),
  status = ref('idle'),
  error = ref('')
const size = 20,
  page = ref(1)
let controller,
  version = 0
const loadingMore = ref(false),
  moreError = ref(''),
  hasNext = ref(false)
const panel = ref(null),
  schedule = ref(null),
  savedMessage = ref(''),
  aiOpen = ref(false),
  aiWaiting = ref(false),
  aiRegion = ref('seoul'),
  preference = ref(''),
  explanation = ref(''),
  basic = ref(false)
const today = () => {
  const now = new Date()
  return new Date(now.getTime() - now.getTimezoneOffset() * 60000).toISOString().slice(0, 10)
}
const aiStartDate = ref(today()),
  aiEndDate = ref(today()),
  aiStartTime = ref('09:00'),
  aiEndTime = ref('19:30'),
  aiDays = ref([]),
  aiDayIndex = ref(0)
const hoursValid = computed(() => validTravelHours(aiStartTime.value, aiEndTime.value))
const aiDay = computed(() => aiDays.value[aiDayIndex.value])
const cached = ref(false)
const someCached = ref(false)
const aiDuration = computed(() => tripDays(aiStartDate.value, aiEndDate.value))
const aiMaxDate = computed(() =>
  tripDays(aiStartDate.value, aiStartDate.value) === 1 ? dateAt(aiStartDate.value, 13) : undefined,
)
const aiDayColor = computed(
  () => ['--color-primary', '--stamp-green', '--stamp-red'][aiDayIndex.value % 3],
)
const aiFitKey = computed(() =>
  JSON.stringify([aiDay.value?.date, aiDay.value?.places.map((p) => p.id)]),
)
const roomDates = ref(null)
watch(
  () => route.query.tripId,
  async (id, _, cleanup) => {
    roomDates.value = null
    if (typeof id !== 'string' || !id) return
    const ctrl = new AbortController()
    cleanup(() => ctrl.abort())
    try {
      const room = await travelApi.request(
        '/rooms/' + encodeURIComponent(id),
        'GET',
        undefined,
        ctrl.signal,
      )
      if (!ctrl.signal.aborted) roomDates.value = room.dates ?? null
    } catch {
      // An unavailable room must not prevent searching for places.
    }
  },
  { immediate: true },
)
const scheduleDates = computed(() => schedule.value?.dates ?? tray.plan.days.map((d) => d.date))
const tripPeriod = computed(() => {
  if (aiMode.value && aiDays.value.length)
    return { startDate: aiDays.value[0].date, endDate: aiDays.value.at(-1).date }
  const dates = scheduleDates.value.filter(Boolean)
  return dates.length
    ? { startDate: dates[0], endDate: dates.at(-1) }
    : roomDates.value?.startDate
      ? {
          startDate: roomDates.value.startDate,
          endDate: roomDates.value.endDate || roomDates.value.startDate,
        }
      : null
})
const visitDate = computed(() => {
  if (aiMode.value && aiDay.value) return aiDay.value.date
  const index = schedule.value?.index ?? tray.plan.index
  if (scheduleDates.value[index]) return scheduleDates.value[index]
  const start = roomDates.value?.startDate
  if (!start) return ''
  const date = dateAt(start, index)
  return date <= (roomDates.value.endDate || start) ? date : ''
})
let messageTimer
function notifySaved(name) {
  savedMessage.value = name
  clearTimeout(messageTimer)
  messageTimer = setTimeout(() => (savedMessage.value = ''), 3000)
}
const transport = ref(route.query.transport === 'car' ? 'car' : 'walk')
const groups = ref([
  {
    title: '누구와 떠나세요?',
    choice: '혼자',
    options: ['혼자', '친구와', '연인과', '가족과', '아이와', '부모님과'],
  },
  {
    title: '어떤 여행을 좋아하세요?',
    choice: '대표 명소',
    options: [
      '대표 명소',
      '맛집 탐방',
      '자연과 힐링',
      '문화·예술',
      '사진 명소',
      '액티비티',
      '쇼핑',
    ],
  },
  {
    title: '일정은 얼마나 채울까요?',
    choice: '적당히',
    options: ['여유롭게', '적당히', '빼곡하게'],
  },
])
const requestedDensity = computed(() =>
  Object.hasOwn(densityDescriptions, route.query.aiDensity)
    ? route.query.aiDensity
    : { 4: '여유롭게', 5: '적당히', 6: '빼곡하게' }[route.query.aiStops] || '적당히',
)
function adjustAiEnd() {
  if (!aiStartDate.value || !aiEndDate.value || aiEndDate.value < aiStartDate.value)
    aiEndDate.value = aiStartDate.value
  else if (aiDuration.value > 14) aiEndDate.value = aiMaxDate.value
}
const appliedArea = computed(() => areaFromRegion(route.query.region || '0'))
const aiMode = computed(() => route.query.view === 'ai' && appliedArea.value !== '0')
const popular = computed(
  () =>
    route.query.view !== 'search' &&
    appliedArea.value === '0' &&
    !route.query.radius &&
    !route.query.keyword &&
    (!route.query.type || route.query.type === '전체'),
)
function startAi() {
  aiRegion.value =
    regionId(draft.value) ||
    picked.value?.source.region ||
    schedule.value?.selectedRegion ||
    'busan'
  if (!Object.hasOwn(regionCodes, aiRegion.value))
    aiRegion.value = regionId(areaFromRegion(aiRegion.value)) || 'seoul'
  if (aiMode.value) {
    transport.value = route.query.transport === 'car' ? 'car' : 'walk'
    if (groups.value[0].options.includes(route.query.aiCompanion))
      groups.value[0].choice = route.query.aiCompanion
    if (groups.value[1].options.includes(route.query.aiStyle))
      groups.value[1].choice = route.query.aiStyle
    preference.value = typeof route.query.aiPreference === 'string' ? route.query.aiPreference : ''
    aiStartDate.value = route.query.aiStart || today()
    aiEndDate.value = route.query.aiEnd || aiStartDate.value
    aiStartTime.value = route.query.aiStartTime || '09:00'
    aiEndTime.value = route.query.aiEndTime || '19:30'
    groups.value[2].choice = requestedDensity.value
  } else {
    aiStartDate.value = roomDates.value?.startDate || scheduleDates.value[0] || today()
    aiEndDate.value = roomDates.value?.endDate || scheduleDates.value.at(-1) || aiStartDate.value
    preference.value = keyword.value
  }
  adjustAiEnd()
  aiOpen.value = true
}
async function requestAi() {
  if (aiDuration.value < 1 || aiDuration.value > 14 || !hoursValid.value) return
  aiWaiting.value = true
  aiOpen.value = true
  showExplore()
  const previous = route.fullPath
  try {
    await navigateSearch({
      name: 'explore',
      query: {
        view: 'ai',
        aiStart: aiStartDate.value,
        aiEnd: aiEndDate.value,
        aiStartTime: aiStartTime.value,
        aiEndTime: aiEndTime.value,
        aiDensity: groups.value[2].choice,
        aiCompanion: groups.value[0].choice,
        aiStyle: groups.value[1].choice,
        aiPreference: preference.value || undefined,
        transport: transport.value,
        region: aiRegion.value,
        preference: [...groups.value.map((g) => g.choice), preference.value]
          .filter(Boolean)
          .join(', ')
          .slice(0, 240),
        tripId: route.query.tripId,
      },
    })
    if (route.fullPath === previous) await load()
  } catch (failure) {
    aiWaiting.value = false
    aiOpen.value = false
    error.value = failure.message
  }
}
const region = computed(
  () => tourismRegions.find((r) => r.id === appliedArea.value) || tourismRegions[0],
)
const regionId = (code) => Object.keys(regionCodes).find((id) => regionCodes[id] === code)
const sort = computed(() =>
  ['name', 'updated'].includes(route.query.sort) ? route.query.sort : 'photo',
)
const keyword = ref(''),
  district = ref(''),
  districts = ref([]),
  districtLoading = ref(false),
  districtError = ref(''),
  districtRetry = ref(0)
const hasFilters = computed(
  () =>
    draft.value !== '0' ||
    keyword.value ||
    category.value !== '전체' ||
    appliedArea.value !== '0' ||
    route.query.keyword ||
    sort.value !== 'photo',
)
watch([draft, districtRetry], async ([code], _, cleanup) => {
  const controller = new AbortController()
  cleanup(() => controller.abort())
  districts.value = []
  districtError.value = ''
  districtLoading.value = code !== '0'
  if (code === '0') return
  try {
    const rows = await travelApi.request(
      '/tourism/districts?region=' + regionId(code),
      'GET',
      undefined,
      controller.signal,
    )
    if (!controller.signal.aborted) districts.value = rows
  } catch {
    if (!controller.signal.aborted) districtError.value = '시·군·구 목록을 불러오지 못했어요.'
  } finally {
    if (!controller.signal.aborted) districtLoading.value = false
  }
})
const category = computed({
  get: () => (tourismTypes.includes(route.query.type) ? route.query.type : '전체'),
  set: (type) =>
    search({ view: 'search', preference: undefined, type, page: '1', place: undefined }),
})
const tray = useExploreTray(),
  panelOpen = ref(true),
  photos = ref(false),
  distanceSort = ref(''),
  hovered = ref(''),
  center = ref(null),
  moved = ref(null)
function openPlanner(
  scheduleDraft = { region: tray.plan.region, days: tray.plan.days, index: tray.plan.index },
) {
  if (!scheduleDraft.days.some((day) => day.places.length)) return
  router.push({
    name: 'planner',
    query: { region: scheduleDraft.region, from: 'tray', tripId: route.query.tripId },
    state: { exploreSchedule: JSON.stringify(scheduleDraft) },
  })
}
function showExplore() {
  hovered.value = ''
  panelOpen.value = true
  browse.value = true
}
function scrollToResults() {
  if (panel.value) panel.value.scrollTop = 0
}
const extra = ref(null),
  weather = ref(null),
  hours = ref(''),
  nearby = ref([]),
  nearStatus = ref('')
const fitKey = computed(() =>
  JSON.stringify([
    route.query.view,
    route.query.preference,
    route.query.region,
    route.query.district,
    route.query.keyword,
    route.query.type,
    route.query.page,
    route.query.lat,
    route.query.lng,
    route.query.radius,
  ]),
)
const browse = ref(false)
const dayPins = computed(() => mapAttractions(schedule.value?.places || []))
const dayKey = computed(() =>
  JSON.stringify([schedule.value?.index, dayPins.value.map((p) => p.id)]),
)
const showRoute = computed(() => !!dayPins.value.length && !browse.value)
watch(dayKey, () => {
  if (popular.value) browse.value = false
  hovered.value = ''
  moved.value = null
})
function switchSchedule() {
  browse.value = !popular.value
  if (aiMode.value) return
  extra.value = null
  if (route.query.place) closeDetail()
}
function selectStop(place) {
  browse.value = false
  openNearby(dayPins.value.find((p) => p.id === place.id))
}
const picked = computed(() =>
  [...destinations.value, ...dayPins.value, extra.value].find(
    (p) => p && p.id === route.query.place,
  ),
)
const scheduledIds = computed(
  () =>
    new Set(
      schedule.value?.scheduledIds ?? tray.plan.days.flatMap((day) => day.places.map((p) => p.id)),
    ),
)
const availableNearby = computed(() =>
  nearby.value.filter((p) => !scheduledIds.value.has(p.source.id)).slice(0, 4),
)
async function addPlace(place) {
  if (!(await schedule.value.add(place))) return
  if (route.query.place) closeDetail()
}
const visiblePlaces = computed(() =>
  popular.value ? sortedPlaces.value.slice(0, 4) : sortedPlaces.value,
)
const sortedPlaces = computed(() => {
  const rows = destinations.value.filter(
    (p) =>
      (route.query.keyword || !scheduledIds.value.has(p.source.id)) && (!photos.value || p.image),
  )
  if (firstStop.value)
    return rows.sort((a, b) => meters(firstStop.value, a) - meters(firstStop.value, b))
  const anchor = distanceSort.value === 'first' ? dayPins.value[0] : center.value
  return distanceSort.value && anchor
    ? rows.sort((a, b) => meters(anchor, a) - meters(anchor, b))
    : rows
})
const overviewPlace = computed(
  () => visiblePlaces.value.find((place) => place.image) ?? visiblePlaces.value[0],
)
const starterRegions = computed(() =>
  tourismRegions
    .filter((r) => ['1', '6', '39', '32'].includes(r.id) && r.id !== appliedArea.value)
    .slice(0, 3),
)
function shortLocality(place) {
  const province = tourismRegions.find((r) => r.id === place.region)?.label || ''
  const parts = (place.address || '').trim().split(/\s+/)
  if (/(특별시|광역시|특별자치시|도)$/.test(parts[0]) || parts[0] === province) parts.shift()
  const district = parts.slice(0, 2).filter((part) => /^[가-힣]+(?:시|군|구|읍|면|동)$/.test(part))
  return [...new Set([province, ...district].filter(Boolean))].join(' ')
}
function setSort(value) {
  if (['center', 'first'].includes(value)) distanceSort.value = value
  else {
    distanceSort.value = ''
    update({ sort: value, page: '1', place: undefined })
  }
}
watch(
  () => dayPins.value.length,
  (n) => {
    if (!n && distanceSort.value === 'first') distanceSort.value = ''
  },
)
const popularRegion = computed(() =>
  popular.value
    ? (schedule.value?.selectedRegion ?? tray.plan.region ?? tray.places[0]?.region) || 'busan'
    : '',
)
const firstStop = computed(() => {
  const p = popular.value && (schedule.value?.places ?? tray.places)[0]
  return Number.isFinite(p?.lat) && Number.isFinite(p?.lng) ? p : null
})
const nearbyRadius = ref(0)
function distanceFromFirst(place) {
  const m = meters(firstStop.value, place)
  return m < 1000 ? Math.round(m) + 'm' : (m / 1000).toFixed(1) + 'km'
}
const popularLabel = computed(
  () =>
    ({ gyeongju: '경주', seongsu: '성수' })[popularRegion.value] ||
    tourismRegions.find((r) => r.id === areaFromRegion(popularRegion.value))?.label,
)
function resetWorkspace() {
  photos.value = false
  distanceSort.value = ''
  browse.value = false
  resetAll()
}
function searchHere() {
  const area = moved.value
  moved.value = null
  search({
    ...area,
    view: undefined,
    preference: undefined,
    region: undefined,
    district: undefined,
    keyword: undefined,
    page: '1',
    place: undefined,
  })
}
function openNearby(p) {
  if (!p) return
  extra.value = p
  select(p)
}
// Fetch event dates only for relevant event cards, limiting concurrent requests.
// The same response supplies the period and the event's detail panel.
const eventDetails = ref({})

const eventIds = computed(() =>
  [
    ...new Set(
      [
        picked.value,
        ...visiblePlaces.value,
        ...dayPins.value,
        ...availableNearby.value,
        ...(aiDay.value?.places || []),
      ]
        .filter(isEvent)
        .map((p) => p.id),
    ),
  ].join(','),
)
watch(
  eventIds,
  async (ids, _, cleanup) => {
    const ctrl = new AbortController()
    cleanup(() => ctrl.abort())
    const queue = ids.split(',').filter((id) => id && !Object.hasOwn(eventDetails.value, id))
    async function worker() {
      while (queue.length && !ctrl.signal.aborted) {
        const id = queue.shift()
        try {
          const details = await travelApi.request(
            '/tourism/details/' + encodeURIComponent(id),
            'GET',
            undefined,
            ctrl.signal,
          )
          if (!ctrl.signal.aborted) eventDetails.value[id] = details ?? null
        } catch {
          if (!ctrl.signal.aborted) eventDetails.value[id] = null
        }
      }
    }
    await Promise.all(Array.from({ length: Math.min(queue.length, 3) }, worker))
  },
  { immediate: true },
)
watch(
  picked,
  (p, _, cleanup) => {
    weather.value = null
    hours.value = ''
    nearby.value = []
    nearStatus.value = ''
    if (!p) return
    const ctrl = new AbortController()
    cleanup(() => ctrl.abort())
    if (!fromGoogle(p))
      travelApi
        .request('/weather/' + encodeURIComponent(p.id), 'GET', undefined, ctrl.signal)
        .then((v) => {
          if (!ctrl.signal.aborted) weather.value = v
        })
        .catch(() => {
          if (!ctrl.signal.aborted) weather.value = { available: false }
        })
    if (!fromGoogle(p) && !isEvent(p))
      travelApi
        .request('/tourism/hours/' + encodeURIComponent(p.id), 'GET', undefined, ctrl.signal)
        .then((v) => {
          if (!ctrl.signal.aborted) hours.value = v.hours
        })
        .catch(() => {})
    nearStatus.value = '주변 여행지를 찾는 중…'
    searchAttractions(
      {
        page: 1,
        areaCode: '0',
        contentTypeId: '0',
        sort: 'photo',
        center: { lat: p.lat, lng: p.lng, radius: 1000 },
      },
      ctrl.signal,
    )
      .then((data) => {
        if (ctrl.signal.aborted) return
        nearby.value = data.places
          .filter((row) => row.id !== p.id && meters(p, row) <= 1000)
          .sort((a, b) => meters(p, a) - meters(p, b))
        nearStatus.value = nearby.value.length ? '' : '반경 안에 다른 여행지가 없습니다.'
      })
      .catch(() => {
        if (!ctrl.signal.aborted) nearStatus.value = '주변 여행지를 불러오지 못했습니다.'
      })
  },
  { immediate: true },
)
function navigateSearch(target) {
  return popular.value ? router.push(target) : router.replace(target)
}
function search(query) {
  return navigateSearch({ name: 'explore', query: { ...route.query, ...query } })
}
function update(query) {
  return router.replace({ name: 'explore', query: { ...route.query, ...query } })
}
watch(
  [
    () => route.query.view,
    () => route.query.preference,
    () => route.query.transport,
    () => route.query.aiStart,
    () => route.query.aiEnd,
    () => route.query.aiStartTime,
    () => route.query.aiEndTime,
    () => route.query.aiStops,
    () => route.query.aiDensity,
    () => route.query.region,
    () => route.query.type,
    () => route.query.page,
    () => route.query.district,
    () => route.query.keyword,
    () => route.query.lat,
    () => route.query.lng,
    () => route.query.radius,
    sort,
    popularRegion,
    () => firstStop.value?.id,
  ],
  () => {
    photos.value = false
    distanceSort.value = ''
    draft.value = appliedArea.value
    district.value =
      route.query.district || { seongsu: '16', gyeongju: '2' }[route.query.region] || ''
    keyword.value = route.query.keyword || ''
    const value = Number(route.query.page || 1)
    page.value =
      !popular.value && Number.isInteger(value) && value >= 1 && value <= 10000 ? value : 1
    load()
  },
  { immediate: true },
)
const fromGoogle = (p) => p.id.startsWith('google-')
function placeLabel(place) {
  if (fromGoogle(place)) return 'Google Maps · ' + place.category
  if (place.id.startsWith('kakao-')) return '카카오맵 · ' + place.category
  return place.category
}
const samePlace = (a, b) =>
  a.name.replace(/\s/g, '') === b.name.replace(/\s/g, '') && meters(a, b) < 120
async function load(append = false) {
  if (append && (!hasNext.value || loadingMore.value || status.value !== 'ready')) return
  controller?.abort()
  controller = new AbortController()
  const current = ++version
  const requestedPage = append ? page.value + 1 : page.value
  loadingMore.value = append
  moreError.value = ''
  if (!append) {
    moved.value = null
    extra.value = null
    destinations.value = []
    total.value = 0
    hasNext.value = false
    error.value = ''
    cached.value = false
    someCached.value = false
    explanation.value = ''
    basic.value = false
    aiDays.value = []
    aiDayIndex.value = 0
    status.value = 'loading'
    browse.value = !popular.value && !resumingProposal
    scrollToResults()
  }
  try {
    const districtName = districts.value.find(
      (d) => String(d.code) === String(route.query.district),
    )?.name
    const extra =
      !append &&
      !popular.value &&
      !aiMode.value &&
      !route.query.radius &&
      (!route.query.district || districtName)
        ? Promise.race([
            googlePlaces(
              route.query.keyword,
              region.value,
              districtName,
              category.value,
              controller.signal,
            ).catch(() => []),
            new Promise((resolve) => setTimeout(() => resolve([]), 4500)),
          ])
        : []
    const data = popular.value
      ? await popularPlaces(
          requestedPage,
          controller.signal,
          popularRegion.value,
          firstStop.value,
          scheduledIds.value,
          nearbyRadius.value,
        )
      : aiMode.value
        ? await aiPlaces(regionId(appliedArea.value), route.query.preference, controller.signal, {
            startDate: route.query.aiStart || today(),
            endDate: route.query.aiEnd || route.query.aiStart || today(),
            startTime: route.query.aiStartTime || '09:00',
            endTime: route.query.aiEndTime || '19:30',
            density: requestedDensity.value,
            transport: route.query.transport === 'car' ? 'car' : 'walk',
          })
        : await searchAttractions(
            {
              regionId: route.query.region,
              areaCode: appliedArea.value,
              district: route.query.district,
              keyword: route.query.keyword,
              sort: sort.value,
              center: route.query.radius
                ? { lat: route.query.lat, lng: route.query.lng, radius: route.query.radius }
                : undefined,
              contentTypeId: typeCode(category.value),
              page: requestedPage,
              size,
            },
            controller.signal,
          ).catch(async (failure) => {
            if (failure.name === 'AbortError' || !(await extra).length) throw failure
            return { places: [], totalCount: 0, hasNext: false }
          })
    if (current !== version) return
    const google = await extra
    if (current !== version) return
    const additions = google.filter((p) => !data.places.some((row) => samePlace(row, p)))
    if (append && cached.value !== !!data.cached) {
      moreError.value = '검색 출처가 바뀌었어요. 첫 페이지부터 다시 불러와 주세요.'
      hasNext.value = false
      return
    }
    cached.value = !!data.cached
    someCached.value = (append && someCached.value) || !!data.someCached
    nearbyRadius.value = data.radius || 0
    explanation.value = data.explanation || ''
    basic.value = !!data.basic
    if (data.details) for (const [id, details] of data.details) eventDetails.value[id] = details
    aiDays.value = data.days || []
    const selected = aiDays.value.findIndex((day) =>
      day.places.some((p) => p.id === route.query.place),
    )
    if (selected >= 0) aiDayIndex.value = selected
    const previous = append
      ? destinations.value.filter(
          (p) => !fromGoogle(p) || !data.places.some((row) => samePlace(row, p)),
        )
      : additions
    const rows = [...previous, ...data.places]
    destinations.value = [...new Map(rows.map((p) => [p.id, p])).values()]
    page.value = requestedPage
    hasNext.value = data.hasNext ?? requestedPage * size < data.totalCount
    total.value = popular.value
      ? destinations.value.length
      : data.totalCount + destinations.value.filter(fromGoogle).length
    status.value = 'ready'
    if (!append && !popular.value && !route.query.place) scrollToResults()
  } catch (failure) {
    if (current === version && failure.name !== 'AbortError') {
      if (append) moreError.value = failure.message
      else {
        error.value = failure.message
        status.value = 'error'
      }
    }
  } finally {
    if (current === version) {
      loadingMore.value = false
      resumingProposal = false
      if (aiWaiting.value) {
        aiWaiting.value = false
        aiOpen.value = false
      }
    }
  }
}
async function applyRegion() {
  const previous = route.fullPath
  const city = tourismRegions.slice(1).find((r) => [r.label, r.province].includes(keyword.value))
  const special =
    keyword.value === '경주' ? 'gyeongju' : keyword.value === '성수' ? 'seongsu' : undefined
  await search({
    view: 'search',
    preference: undefined,
    lat: undefined,
    lng: undefined,
    radius: undefined,
    region: special || city?.id || draft.value,
    district: city || special ? undefined : district.value || undefined,
    keyword: city || special ? undefined : keyword.value || undefined,
    page: '1',
    place: undefined,
  })
  if (previous === route.fullPath) {
    page.value = 1
    load()
  }
}
function resetAll() {
  draft.value = '0'
  district.value = ''
  keyword.value = ''
  update({
    view: undefined,
    preference: undefined,
    lat: undefined,
    lng: undefined,
    radius: undefined,
    region: undefined,
    transport: undefined,
    aiStart: undefined,
    aiEnd: undefined,
    aiStartTime: undefined,
    aiEndTime: undefined,
    aiStops: undefined,
    aiDensity: undefined,
    aiCompanion: undefined,
    aiStyle: undefined,
    aiPreference: undefined,
    district: undefined,
    keyword: undefined,
    type: undefined,
    sort: undefined,
    page: undefined,
    place: undefined,
  })
}
function chooseAiDay(index) {
  aiDayIndex.value = index
  hovered.value = ''
  if (route.query.place) update({ place: undefined })
  scrollToResults()
}
async function addAiPlace(place) {
  const day = aiDays.value.find((d) => d.places.some((p) => p.id === place.id))
  if (
    day &&
    (await schedule.value?.addForDate(
      place.source,
      day.date,
      aiDays.value.map((d) => d.date),
    ))
  ) {
    if (route.query.place) closeDetail()
  }
}
function applyAiCourse() {
  if (tray.total && !window.confirm('기존 내 일정을 이 추천 코스로 교체할까요?')) return
  try {
    const days = aiDays.value.map((day) => ({
      date: day.date,
      places: day.places.map((p) => p.source),
    }))
    tray.previewCourse(
      { days, mode: basic.value ? 'basic' : 'ai', explanation: explanation.value },
      { days: days.length, region: regionId(appliedArea.value) },
    )
    for (const [i, day] of aiDays.value.entries()) {
      tray.plan.days[i].start = day.start
      tray.plan.days[i].stays = Object.fromEntries(
        day.items.filter((item) => item.place).map((item) => [item.place.id, item.stay]),
      )
    }
    tray.applyCourse()
    notifySaved('추천 코스 전체를 내 일정에 적용했어요.')
    resetWorkspace()
  } catch (failure) {
    notifySaved(failure.message)
  }
}
function closeDetail() {
  const list = router.resolve({ name: 'explore', query: { ...route.query, place: undefined } })
  if (window.history.state?.back === list.fullPath) router.back()
  else router.replace(list.fullPath)
}
function select(place) {
  if (aiMode.value) {
    const day = aiDays.value.findIndex((d) => d.places.some((p) => p.id === place.id))
    if (day >= 0) aiDayIndex.value = day
  }
  if (!dayPins.value.some((p) => p.id === place.id)) browse.value = true
  if (route.query.place !== place.id) {
    const target = { name: 'explore', query: { ...route.query, place: place.id } }
    if (route.query.place) router.replace(target)
    else router.push(target)
  }
  panelOpen.value = true
}
function propose(place) {
  proposal.select(place.attraction)
  router.push({ path: '/propose', query: { tripId: route.query.tripId } })
}
onMounted(() => {
  if (resumingProposal) {
    if (schedule.value?.places.length && !schedule.value.places.some((p) => p.missing)) {
      schedule.value.propose()
    }
    router.replace({ path: route.path, query: route.query, hash: '' })
  }
})
onBeforeUnmount(() => {
  clearTimeout(messageTimer)
  version++
  controller?.abort()
})
</script>
<style scoped>
.explore {
  width: 100%;
  height: calc(100dvh - 64px);
  display: flex;
  flex-direction: column;
  color: var(--color-text);
}
.sr-only {
  position: absolute;
  clip-path: inset(50%);
  height: 1px;
  width: 1px;
  overflow: hidden;
}
.filters {
  display: grid;
  grid-template-columns: minmax(0, 1fr);
  gap: 6px;
  padding: 10px clamp(12px, 2vw, 28px) 6px;
  background: var(--color-background);
  border-bottom: 1px solid var(--color-border);
}
.search {
  display: grid;
  grid-template-columns: 130px 140px minmax(180px, 1fr) auto 44px;
  gap: 8px;
  max-width: 1050px;
}
.search select,
.search input[type='search'],
.date-filter {
  min-width: 0;
  height: 38px;
  border: 1px solid var(--color-border);
  background: white;
  border-radius: 9px;
  color: var(--color-primary);
  font-size: 0.86rem;
  padding: 0 12px;
}
.search input[type='search'] {
  min-width: 180px;
  width: 100%;
}
.date-filter,
.departure {
  display: flex;
  align-items: center;
  gap: 6px;
  white-space: nowrap;
}
.date-filter {
  padding: 0 9px;
}
.date-filter button {
  border: none;
  background: none;
  color: var(--ink-muted);
  padding: 0 3px;
  font-size: 1.1rem;
}
.departure {
  position: relative;
  cursor: pointer;
  flex: 1;
  justify-content: center;
  height: 100%;
}
.date-filter:focus-within,
.date-filter:hover {
  border-color: var(--color-primary);
}
.departure input {
  position: absolute;
  inset: 0;
  width: 100%;
  height: 100%;
  opacity: 0;
  cursor: pointer;
  min-width: 0;
}
.search-submit,
.primary {
  background: var(--color-primary);
  color: var(--color-on-brand);
  font-weight: 700;
  border: 0;
  border-radius: 9px;
  padding: 9px 14px;
}
.search-submit {
  width: 100%;
  display: grid;
  place-items: center;
  padding: 8px;
}
.filters :deep(.categories) {
  flex-wrap: nowrap;
  overflow-x: auto;

  padding: 3px;
}
.filters :deep(.categories button) {
  white-space: nowrap;
  gap: 4px;
  padding: 6px 10px;
  font-size: 0.8rem;
}
.workspace {
  --sidebar: 400px;
  position: relative;
  flex: 1;
  min-height: 0;
  isolation: isolate;
  overflow: hidden;
}
.workspace.closed {
  --sidebar: 0px;
}
.map-stage {
  anchor-name: --explore-map;
  position: absolute;
  inset: 0 0 0 var(--sidebar);
}
.floating {
  position: absolute;
  background: var(--color-background);
  border: 1px solid var(--color-border);
  box-shadow: 0 3px 15px #29233220;
  border-radius: 24px;
}
.explore-panel {
  display: flex;
  flex-direction: column;
  position: absolute;
  inset: 0 auto 0 0;
  width: var(--sidebar);
  background: var(--color-background);
  overflow: hidden;
  overscroll-behavior: contain;
  border-right: 1px solid var(--color-border);
  box-shadow: 4px 0 20px rgba(0, 0, 0, 0.06);
}
.back-plan {
  flex: none;
  border: 0;
  background: white;
  text-align: left;
  color: var(--color-primary);
  font-size: 0.92rem;
  font-weight: 700;
  padding: 14px 18px;
}
.back-plan:hover {
  background: var(--sky);
}
.results-panel {
  background: var(--cloud);
  border-top: 1px solid var(--color-border);
  padding-top: 6px;
  flex: 1;
  min-height: 0;
  overflow: auto;
  overscroll-behavior: contain;
}
.panel-toggle {
  left: var(--sidebar);
  top: 50%;
  transform: translateY(-50%);
  width: 24px;
  height: 50px;
  padding: 0;
  border-radius: 0 8px 8px 0;
  background: white;
  box-shadow: 3px 1px 7px #17325b26;
  border-left: 0;
  z-index: 1;
  color: var(--ink-muted);
  font-size: 1.4rem;
}
.overview {
  top: 64px;
  left: 50%;
  transform: translateX(-50%);
  max-width: calc(100% - 36px);
  width: max-content;
  overflow: hidden;
  border-radius: 15px;
}
.preview-place,
.region-start {
  display: flex;
  align-items: center;
  gap: 10px;
  padding: 8px 12px;
}
.preview-place {
  width: 100%;
  background: transparent;
  text-align: left;
  border: 0;
}
.preview-thumb {
  width: 44px;
  height: 44px;
  border-radius: 9px;
  flex: none;
}
.preview-place span:nth-child(2) {
  display: grid;
  min-width: 0;
}
.overview small {
  font-size: 0.73rem;
  color: var(--color-primary);
}
.overview strong {
  font-weight: 680;
  font-size: 0.9rem;
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
}
.region-start a {
  font-size: 0.8rem;
  color: var(--color-primary);
  white-space: nowrap;
}
.loading-preview {
  display: block;
  padding: 9px 14px;
  font-size: 0.82rem;
}
.area-search {
  top: 64px;
  white-space: nowrap;
  left: 50%;
  transform: translateX(-50%);
  padding: 8px 15px;
  font-size: 0.84rem;
  font-weight: 650;
  color: var(--color-primary);
}
.filters :deep(.categories svg) {
  width: 14px;
  height: 14px;
}
.skeleton-row {
  display: grid;
  gap: 10px;
  margin-bottom: 16px;
  padding-bottom: 22px;
}
.skeleton-row i,
.skeleton-row span {
  background: var(--color-background-mute);
  border-radius: 12px;
}
.skeleton-row i {
  height: 68px;
}
.skeleton-row span {
  margin-left: 14px;
  width: 58%;
  height: 14px;
  box-shadow: 0 19px var(--color-background-soft);
}
@media (prefers-reduced-motion: no-preference) {
  .skeleton-row {
    animation: pulse 1.3s ease-in-out infinite alternate;
  }
  @keyframes pulse {
    to {
      opacity: 0.48;
    }
  }
}
.list-state {
  text-align: center;
  padding: 24px 8px;
  display: grid;
  justify-items: center;
  gap: 10px;
}
.list-state svg {
  width: 30px;
  height: 30px;
  color: var(--color-primary);
}
.list-state button,
.load-more {
  padding: 8px 14px;
  border-color: var(--color-border);
  border-radius: 12px;
  color: var(--color-primary);
}
.load-more {
  width: 100%;
  margin-top: 12px;
  font-weight: 650;
}
.list,
.detail {
  padding: 20px;
  padding-top: 0;
}
.results-toolbar small,
.detail > small {
  color: var(--color-primary);
  font-weight: 720;
}
.results-toolbar h2,
.detail h2 {
  font-size: 1.5rem;
  margin: 3px 0 12px;
}
em {
  color: var(--color-primary);
  font-weight: 750;
  font-style: normal;
}
.tools {
  display: flex;
  align-items: center;
  flex-wrap: wrap;
  gap: 5px;
  margin: 0 0 16px;
  padding-bottom: 14px;
  border-bottom: 1px solid var(--color-border);
}
.tools :is(button, select),
.tray-items button {
  font-size: 0.76rem;
  padding: 5px 8px;
  border: 1px solid var(--color-border);
  border-radius: 20px;
}
.tools button[aria-pressed='true'] {
  background: var(--color-secondary);
  color: var(--color-primary);
}
.tools :is(button, select) {
  height: 32px;
}
.list article {
  display: flex;
  align-items: center;
  gap: 10px;

  padding: 13px 0;
}
.list article.lit,
.list article:focus-within {
  background: var(--sky);
}
.result {
  display: flex;
  align-items: center;
  gap: 12px;
  min-width: 0;
  flex: 1;
  padding: 0;
  border: 0;
  background: transparent;
  text-align: left;
}
.card-image {
  flex: none;
  width: clamp(44px, 5vw, 54px);
  aspect-ratio: 1;
  border-radius: var(--radius-control);
}
.card-copy {
  display: grid;
  gap: 3px;
  min-width: 0;
  flex: 1;
}
.card-copy strong {
  font-weight: 750;
  color: var(--color-heading);
  font-size: 1rem;
  line-height: 1.4;
}
.card-copy small,
.detail p,
.address {
  font-size: 0.79rem;
  color: var(--ink-muted);
}
.card-copy small {
  color: var(--stamp-green);
  font-weight: 600;
}
.card-copy > * {
  white-space: nowrap;
  text-overflow: ellipsis;
  overflow: hidden;
}
.card-copy > .event-period {
  white-space: normal;
  overflow: visible;
  overflow-wrap: anywhere;
}
.search-summary {
  margin: 0 0 10px;
  font-size: 0.82rem;
  color: var(--ink-muted);
}
.detail-period {
  margin-top: 12px;
  font-size: 0.85rem;
}
.event-facts {
  display: grid;
  gap: 5px;
  margin-bottom: 14px;
}
.event-facts strong {
  color: var(--color-heading);
  margin-right: 5px;
}
.add,
.intro button {
  border: 0;
  background: var(--sky);
  border-radius: var(--radius-pill);
  font-weight: 700;
  color: var(--color-primary);
  padding: 0.6rem 0.8rem;
  font-size: 0.83rem;
}
.add:hover {
  background: var(--color-primary);
  color: var(--paper);
}
.intro {
  color: var(--ink-muted);
  font-size: 0.87rem;
  line-height: 1.55;
  margin: 0 0 1rem;
}
.intro button {
  margin-top: 0.6rem;
}
.map-tools {
  position: absolute;
  top: 12px;
  left: 14px;
  display: flex;
  gap: 8px;
}
.map-tools .floating {
  position: static;
  display: flex;
  align-items: center;
  gap: 6px;
  height: 40px;
  padding: 0 14px;
  font-size: 0.85rem;
  font-weight: 700;
  white-space: nowrap;
  color: var(--color-primary);
}
.map-tools .ai-pick {
  background: var(--color-primary);
  color: white;
}
.ai-pick svg {
  width: 26px;
  height: 25px;
}
.ai-options,
.ai-options label {
  display: grid;
  gap: 0.5rem;
}
.ai-options {
  gap: 1rem;
}
.ai-options .primary {
  min-height: 44px;
  background: var(--color-primary);
  color: var(--paper);
  border: 0;
  border-radius: var(--radius-control);
  font-weight: 700;
}
.saved-message {
  position: fixed;
  bottom: 2rem;
  left: 50%;
  transform: translateX(-50%);
  padding: 0.75rem 1rem;
  border-radius: var(--radius-control);
  background: var(--color-primary);
  color: var(--paper);
  z-index: 10;
  pointer-events: none;
}
@media (max-width: 720px) {
  .tray .tray-items {
    display: none;
  }
  .add {
    padding: 0.6rem;
  }
}
button:disabled {
  opacity: 0.52;
  cursor: default;
}
.tray {
  left: 50%;
  bottom: 32px;
  transform: translateX(-50%);
  width: max-content;
  max-width: calc(100% - 36px);
  display: flex;
  align-items: center;
  gap: 10px;
  padding: 9px 12px;
  border-radius: 22px;
}

.tray-items {
  min-width: 0;
}
.tray strong {
  font-weight: 750;
  white-space: nowrap;
}
.tray-items {
  display: flex;
  flex: 1;
  gap: 5px;
  align-items: center;
  overflow-x: auto;
}
.tray-items button,
.primary {
  white-space: nowrap;
}
.tray em {
  font-size: 0.8rem;
}
.back,
.near {
  border: 0;
  background: none;
  padding: 4px 0;
  margin-top: 0;
}
.back {
  margin-bottom: 12px;
  color: var(--ink-muted);
}
.cover {
  width: 100%;
  height: auto;
  aspect-ratio: 16/9;
  border-radius: 12px;
  margin-bottom: 14px;
}
.facts {
  display: grid;
  grid-template-columns: repeat(2, minmax(0, 1fr));
  gap: 8px;
  margin: 16px 0;
}
.facts > div {
  display: grid;
  align-content: start;
  gap: 5px;
  padding: 12px;
  border-radius: 12px;
  background: var(--cloud);
}
.facts span {
  display: flex;
  align-items: center;
  gap: 5px;
  color: var(--ink-muted);
  font-size: 0.75rem;
}
.facts svg {
  width: 15px;
  color: var(--color-primary);
}
.facts strong {
  font-weight: 650;
  font-size: 0.84rem;
}
.wide {
  width: 100%;
  padding: 9px;
  margin-bottom: 6px;
}
.near {
  display: flex;
  justify-content: space-between;
  width: 100%;
  border-bottom: 1px solid var(--color-border);
  padding: 10px 0;
  text-align: left;
  gap: 8px;
}
.near > small {
  flex: none;
}
.detail h3 {
  margin-top: 16px;
}
.district-error {
  font-size: 0.8rem;
  text-align: center;
}
@media (prefers-reduced-motion: no-preference) {
  .slide-enter-active,
  .slide-leave-active {
    transition:
      opacity 0.12s,
      transform 0.12s;
  }
  .slide-enter-from,
  .slide-leave-to {
    opacity: 0;
    transform: translateX(-6px);
  }
}
@media (max-width: 760px) {
  .filters {
    padding: 6px 10px;
    gap: 4px;
  }
  .search {
    grid-template-columns: minmax(0, 1fr) minmax(0, 1fr) auto 40px;
    gap: 5px;
  }
  .search select {
    padding: 0 4px;
    font-size: 0.78rem;
  }
  .date-filter {
    grid-row: 1;
    grid-column: 3/5;
    font-size: 0.76rem;
    padding: 0 5px;
    gap: 2px;
  }
  .search input[type='search'] {
    grid-row: 2;
    grid-column: 1/4;
  }
  .search-submit {
    grid-row: 2;
    grid-column: 4;
  }
}
@media (max-width: 900px) {
  .map-tools {
    left: 8px;
    top: 8px;
    gap: 5px;
  }
  .map-tools .floating {
    height: 34px;
    font-size: 0.76rem;
    padding: 0 9px;
  }
  .map-tools svg {
    width: 20px;
  }
  .overview,
  .area-search {
    top: 50px;
  }
}
@media (max-width: 800px) {
  .explore {
    height: calc(100dvh - 95px);
  }
}
@media (max-width: 720px) {
  .workspace {
    --sheet: 58%;
    --sidebar: 0px;
  }
  .workspace.closed {
    --sheet: 0%;
  }
  .map-stage {
    inset: 0 0 var(--sheet);
  }
  .explore-panel {
    inset: auto 0 0;
    width: 100%;
    height: var(--sheet);
    border-top: 1px solid var(--color-border);
  }
  .panel-toggle {
    top: auto;
    bottom: var(--sheet);
    left: 12px;
    width: 46px;
    height: 28px;
    transform: none;
    border-radius: 10px 10px 0 0;
    font-size: 0;
  }
  .panel-toggle::after {
    content: '⌄';
    font-size: 1rem;
  }
  .closed .panel-toggle::after {
    content: '⌃';
  }
  .list,
  .detail {
    padding: 16px;
  }
  .tray {
    max-width: calc(100% - 20px);
    bottom: 26px;
    gap: 6px;
    flex-wrap: wrap;
    justify-content: center;
  }
  .tray-items {
    max-width: 125px;
  }
  .tray .primary {
    padding: 6px 9px;
    font-size: 0.75rem;
  }
}

.list {
  margin: 16px 16px 0 34px;
  padding: 0 0 20px 20px;
  border-left: 1px solid var(--color-border);
}
.trail-label {
  position: relative;
  font-size: 0.85rem;
  font-weight: 750;
  color: var(--color-primary);
  margin-bottom: 8px;
}
.trail-label::before {
  content: '';
  position: absolute;
  left: -25px;
  top: 50%;
  transform: translateY(-50%);
  width: 9px;
  height: 9px;
  border-radius: 50%;
  background: var(--color-primary);
}
.list .card-copy strong {
  font-size: 0.91rem;
}
.list .add {
  min-height: 40px;
  white-space: nowrap;
  padding: 0.5rem 0.85rem;
}
.list .add:disabled {
  background: var(--color-background);
  color: var(--stamp-green);
}
.ai-options fieldset {
  border: 0;
  padding: 0;
  margin: 0;
  min-width: 0;
}
.ai-options legend,
.ai-options label {
  font-size: 0.93rem;
  font-weight: 700;
}
.ai-day-header {
  flex: none;
  /* background: var(--paper); */
  padding: 12px 16px;
  display: grid;
  gap: 10px;
}
.ai-day-heading {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 8px;
}
.ai-day-heading button {
  border: 0;
  background: none;
  color: var(--color-primary);
  font-size: 0.82rem;
}
.ai-tabs {
  display: flex;
  gap: 7px;
  overflow-x: auto;
}
.ai-tabs button {
  flex: none;
  border: 1px solid var(--color-primary);
  background: var(--color-primary);
  color: var(--color-on-brand);
  border-radius: 10px;
  padding: 7px 12px;
  display: grid;
  gap: 2px;
}
.ai-tabs button[aria-pressed='true'] {
  background: var(--color-primary);
  border-color: var(--color-primary);
  color: var(--color-on-brand);
  font-weight: 750;
}
.ai-tabs small {
  font-size: 0.72rem;
}
.ai-apply {
  width: 100%;
}
.ai-day-summary {
  margin: 12px 0 18px;
}
.ai-waiting {
  min-height: 18rem;
  display: grid;
  place-content: center;
  justify-items: center;
  gap: 12px;
  padding: 2rem;
  text-align: center;
}
.ai-waiting h3 {
  font-size: 1.35rem;
}
.ai-waiting p {
  max-width: 28rem;
  color: var(--ink-muted);
  line-height: 1.6;
}
.ai-spinner {
  width: 56px;
  height: 56px;
  border: 5px solid var(--sky);
  border-top-color: var(--color-primary);
  border-radius: 50%;
  animation: ai-spin 0.8s linear infinite;
}
@keyframes ai-spin {
  to {
    transform: rotate(360deg);
  }
}
.ai-day-summary p {
  font-size: 0.84rem;
  color: var(--ink-muted);
}
.ai-timeline-item {
  border-bottom: 1px solid var(--color-border);
  padding: 10px 0;
}
.ai-time {
  font-weight: 750;
  font-size: 0.85rem;
  color: var(--color-primary);
  font-variant-numeric: tabular-nums;
}
.ai-time small {
  font-weight: 500;
  color: var(--ink-muted);
}
.ai-travel {
  font-size: 0.76rem;
  margin-bottom: 5px;
  color: var(--ink-muted);
}
.ai-break {
  font-size: 0.86rem;
  margin-top: 5px;
}
.ai-timeline .card-copy > .ai-activity {
  color: var(--ink-muted);
  font-size: 0.8rem;
  white-space: normal;
}
.ai-timeline .card-copy > .ai-availability {
  display: inline-flex;
  align-items: center;
  gap: 4px;
  color: var(--ink-muted);
  font-size: 0.76rem;
  white-space: normal;
}
.ai-warning {
  color: #a65117 !important;
  font-size: 0.83rem;
}
.ai-options fieldset .ai-date-fields {
  display: grid;
  grid-template-columns: repeat(2, minmax(0, 1fr));
}
.ai-options fieldset small {
  display: block;
  margin-top: 8px;
  line-height: 1.5;
  color: var(--ink-muted);
}
.ai-options fieldset div {
  display: flex;
  gap: 7px;
  flex-wrap: wrap;
  margin-top: 9px;
}
.ai-options fieldset button {
  border: 1px solid var(--color-border);
  border-radius: 30px;
  padding: 9px 13px;
  font-size: 0.86rem;
  color: var(--ink-muted);
  background: var(--paper);
}
.ai-options fieldset [aria-pressed='true'] {
  color: var(--color-primary);
  background: var(--sky);
  border-color: currentColor;
  font-weight: 750;
}
.ai-options :is(input, select) {
  min-width: 0;
  width: 100%;
  padding: 10px;
  border-radius: 12px;
  border: 1px solid var(--color-border);
}
.ai-options .primary {
  border-radius: 14px;
  border: 0;
  font-weight: 750;
}
@media (max-width: 480px) {
  .list {
    margin-left: 20px;
    margin-right: 10px;
    padding-left: 12px;
  }
  .trail-label::before {
    left: -17px;
  }
  .list .result {
    gap: 8px;
  }
}

@media (max-width: 1100px) {
  .map-tools .ai-pick span,
  .map-tools .ai-pick svg {
    display: none;
  }
  .map-tools .floating {
    font-size: 0.76rem;
    height: 34px;
    padding: 0 9px;
  }
  .map-tools {
    gap: 5px;
    left: 8px;
    top: 8px;
  }
}
@media (max-width: 360px), (min-width: 721px) and (max-width: 760px) {
  .map-tools .floating {
    padding: 0 6px;
    font-size: 0.71rem;
  }
}
</style>
