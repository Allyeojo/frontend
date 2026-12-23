<template>
  <form class="stack booking" @submit.prevent="submit">
    <p v-if="error" class="form-error" role="alert">{{ error }}</p>
    <div class="boxed-field">
      <label class="field-label" for="trip-title">여행방 이름</label
      ><input
        id="trip-title"
        autofocus
        v-model.trim="form.title"
        maxlength="100"
        placeholder="예: 함께 떠나는 경주 산책"
        required
      />
    </div>

    <div class="boxed-field">
      <label class="field-label" for="trip-area">여행 지역</label
      ><select id="trip-area" v-model="form.areaCode" required>
        <option disabled value="">지역 선택</option>
        <option
          v-for="area in AREAS.filter((area) => area.code !== '0')"
          :key="area.code"
          :value="area.code"
        >
          {{ area.name }}
        </option>
        <option value="gyeongju">경주 (경북)</option>
      </select>
    </div>
    <section class="dates" aria-label="여행 기간">
      <div class="range">
        <label class="boxed-field" for="trip-date"
          ><span class="field-label">출발일</span>
          <input id="trip-date" v-model="form.travelDate" type="date" required />
        </label>
        <label class="boxed-field" for="trip-end"
          ><span class="field-label">도착일 (선택)</span>
          <input
            id="trip-end"
            v-model="form.endDate"
            type="date"
            :min="form.travelDate"
            :aria-invalid="invalidRange"
            aria-describedby="duration"
            @input="preset = null"
          />
        </label>
        <p id="duration" aria-live="polite" :class="{ invalid: invalidRange }">
          {{
            invalidRange
              ? '도착일은 출발일과 같거나 이후여야 해요.'
              : nights === null
                ? '출발일을 선택해 주세요. 도착일을 비우면 당일치기로 설정돼요.'
                : nights === 0
                  ? '당일치기'
                  : nights + '박 ' + (nights + 1) + '일 여행'
          }}
        </p>
      </div>
    </section>
    <div class="boxed-field">
      <label class="field-label" for="trip-vote-deadline">투표 마감 시간</label>
      <input id="trip-vote-deadline" v-model="form.voteDeadline" type="datetime-local" required />
      <small>마감 후에는 투표가 잠기고 방장이 최종 여행지를 선택해요.</small>
    </div>
    <div class="submit-bar">
      <BaseButton type="submit" :disabled="busy || invalidRange">{{
        busy ? '만드는 중…' : '여행방 만들기'
      }}</BaseButton>
    </div>
  </form>
</template>
<script setup>
import { computed, reactive, ref, watch } from 'vue'
import { useRouter } from 'vue-router'

import BaseButton from '../common/BaseButton.vue'
import { tripsApi } from '../../api/trips.js'
import { AREAS } from '../../config/places.js'
const router = useRouter()
const defaultDeadline = () => {
  const date = new Date(Date.now() + 7 * 86400000)
  date.setMinutes(date.getMinutes() - date.getTimezoneOffset())
  return date.toISOString().slice(0, 16)
}
const form = reactive({
    title: '',
    areaCode: '',
    travelDate: '',
    endDate: '',
    voteDeadline: defaultDeadline(),
  }),
  error = ref(''),
  busy = ref(false)
const preset = ref(0)
const nights = computed(() =>
  form.travelDate
    ? (Date.parse(form.endDate || form.travelDate) - Date.parse(form.travelDate)) / 86400000
    : null,
)
const invalidRange = computed(() => nights.value !== null && nights.value < 0)
function applyPreset(count) {
  preset.value = count
  if (!form.travelDate) {
    form.endDate = ''
    return
  }
  const end = new Date(form.travelDate)
  end.setUTCDate(end.getUTCDate() + count)
  form.endDate = end.toISOString().split('T')[0]
}
watch(
  () => form.travelDate,
  () => {
    if (preset.value !== null) applyPreset(preset.value)
  },
)
async function submit() {
  if (busy.value || invalidRange.value) return
  if (!form.title.trim() || !form.areaCode || !form.travelDate || !form.voteDeadline) {
    error.value = '방 이름, 지역, 여행 날짜를 입력해 주세요.'
    return
  }
  busy.value = true
  error.value = ''
  try {
    const trip = await tripsApi.create({
      ...form,
      region: form.areaCode === 'gyeongju' ? 'gyeongju' : undefined,
      title: form.title.trim(),
    })
    await router.replace('/trips/' + trip.id)
  } catch (failure) {
    error.value = failure.message
  } finally {
    busy.value = false
  }
}
</script>

<style scoped>
.booking.stack {
  gap: var(--space-4);
}
.booking .boxed-field {
  min-width: 0;
  border: 0;
  padding: 0;
  gap: 0.35rem;
}
.booking .field-label {
  color: var(--color-heading);
}
.booking .boxed-field :is(input, select) {
  font-size: 0.95rem;
  min-height: 2.85rem;
  border: 1px solid var(--color-border);
  border-radius: var(--radius-control);
  background: var(--color-background);
  color: var(--color-heading);
  padding: 0.55rem 0.75rem;
}
.booking .boxed-field :is(input, select):focus-visible {
  outline: 2px solid var(--color-primary);
  outline-offset: 1px;
}
.dates {
  border-block: 1px dashed var(--color-border-hover);
  padding-block: var(--space-4);
}
.shortcuts {
  display: flex;
  gap: 0.45rem;
  margin-bottom: var(--space-3);
  flex-wrap: wrap;
}
.shortcuts button {
  padding: 0.4rem 0.85rem;
  border-radius: var(--radius-pill);
  background: var(--color-background);
  color: var(--color-text);
  border: 1px solid var(--color-border);
  font-size: 0.84rem;
  font-weight: 650;
  cursor: pointer;
}
.shortcuts button[aria-pressed='true'] {
  background: var(--sky);
  border-color: var(--color-primary);
  color: var(--color-primary);
}
.range {
  display: grid;
  grid-template-columns: repeat(auto-fit, minmax(min(100%, 10rem), 1fr));
  gap: var(--space-3);
}
.range input {
  font-variant-numeric: tabular-nums;
}
#duration {
  font-size: 0.84rem;
  margin-top: 0.6rem;
  color: var(--stamp-green);
  font-weight: 650;
}
#duration.invalid {
  color: var(--color-primary);
}
.booking input[aria-invalid='true'] {
  border-color: var(--stamp-red);
}
.submit-bar {
  position: sticky;
  bottom: 0;
  background: var(--paper);
  padding-block: 0.25rem;
}
.submit-bar button {
  width: 100%;
  min-height: 3rem;
  border-radius: var(--radius-pill);
}
</style>
