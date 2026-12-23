<template>
  <form class="stack" @submit.prevent="submit">
    <div class="boxed-field">
      <label class="field-label" for="invite-code">초대 코드</label
      ><input
        id="invite-code"
        :value="code"
        @input="normalize"
        aria-describedby="invite-help"
        pattern="[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}"
        autocomplete="off"
        autocapitalize="characters"
        placeholder="초대 코드 입력"
        required
      />
      <small id="invite-help"
        >하이픈을 포함한 36자리 코드입니다. 공백과 대소문자는 자동으로 정리됩니다.</small
      >
    </div>
    <div class="row">
      <BaseButton type="submit" :disabled="busy">{{
        busy ? '참여 중…' : '여행방 참여'
      }}</BaseButton>
    </div>
    <div v-if="error" class="panel" role="alert">
      <h2>코드를 확인해 주세요</h2>
      <p>{{ error }}</p>
    </div>
  </form>
</template>
<script setup>
import { ref } from 'vue'
import { useRouter } from 'vue-router'

import BaseButton from '../common/BaseButton.vue'
import { tripsApi } from '../../api/trips.js'
const code = ref(''),
  error = ref(''),
  busy = ref(false),
  router = useRouter()
function normalize(event) {
  code.value = event.target.value.replace(/\s/g, '').toLowerCase()
  event.target.value = code.value
}
async function submit() {
  if (busy.value) return
  busy.value = true
  error.value = ''
  try {
    const trip = await tripsApi.join({ inviteCode: code.value.trim() })
    await router.replace('/trips/' + trip.id)
  } catch (failure) {
    error.value = failure.message
  } finally {
    busy.value = false
  }
}
</script>
