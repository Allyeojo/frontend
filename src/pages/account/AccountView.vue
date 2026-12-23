<template>
  <section class="account-shell" :class="{ guest: !member }">
    <div class="account-card">
      <RouterLink v-if="!member" class="home-link" to="/" aria-label="어디갈래 홈">
        <svg width="34" height="34" viewBox="0 0 24 24" fill="currentColor" aria-hidden="true">
          <path
            d="M21 3c-1-1-2.7-.3-3.7.7L13 8 4 6 2 8l7 4-4 5-3-.3-1 1 4 1.7L6.7 23l1-1-.3-3 5-4 4 7 2-2-2-9 4.3-4.3C21.7 5.7 22 4 21 3Z"
          />
        </svg>
      </RouterLink>
      <form v-if="!member && pendingGoogle" @submit.prevent="run('Google', pendingGoogle)">
        <h1>기존 계정 연결</h1>
        <p>
          같은 이메일로 가입한 계정이 있어요. 처음 한 번만 어디갈래 비밀번호를 입력하면 다음부터
          Google로 로그인할 수 있어요.
        </p>
        <label
          >어디갈래 비밀번호<input
            v-model="password"
            type="password"
            autocomplete="current-password"
            required
        /></label>
        <button class="submit" :disabled="busy">연결하고 로그인</button>
        <button type="button" class="forgot" :disabled="busy" @click="setMode(null)">취소</button>
      </form>
      <div v-else-if="!member && !emailOpen" class="welcome">
        <h1>어디갈래에 오신 걸 환영해요</h1>
        <p class="intro">가고 싶은 곳을 모아<br />친구들과 함께 여행을 계획해 보세요</p>
        <div class="methods">
          <GoogleSignIn :inert="busy" @credential="run('Google', $event)" />
          <button class="email-button" type="button" :disabled="busy" @click="setMode('로그인')">
            <svg
              width="20"
              height="20"
              viewBox="0 0 24 24"
              fill="none"
              stroke="currentColor"
              stroke-width="1.8"
              aria-hidden="true"
            >
              <rect x="2" y="4" width="20" height="16" rx="3" />
              <path d="m3 6 9 7 9-7" />
            </svg>
            이메일로 계속하기
          </button>
        </div>
      </div>
      <template v-else>
        <h1>{{ member ? '내 계정' : mode }}</h1>
        <nav v-if="!member" class="account-tabs" aria-label="계정 메뉴">
          <button
            v-for="m in ['로그인', '회원가입']"
            :key="m"
            type="button"
            :aria-pressed="mode === m"
            @click="setMode(m)"
          >
            {{ m }}
          </button>
        </nav>

        <div v-if="issued" class="recovery">
          <p>비밀번호 복구 코드를 안전하게 보관하세요.</p>
          <strong>{{ issued }}</strong
          ><button @click="issued = ''">보관 완료</button>
        </div>
        <form v-if="member" @submit.prevent="run('수정')">
          <p>{{ member.email }}</p>
          <label>이름<input v-model="name" required maxlength="80" /></label>
          <button class="submit" :disabled="busy">변경 사항 저장</button>
          <div class="account-links">
            <button type="button" @click="run('로그아웃')">로그아웃</button
            ><button type="button" @click="withdraw">회원 탈퇴</button>
          </div>
        </form>
        <form v-else @submit.prevent="run(mode)">
          <label v-if="mode === '회원가입'"
            >이름<input v-model="name" autocomplete="name" required maxlength="80"
          /></label>
          <label
            >이메일<input
              v-model="email"
              type="email"
              autocomplete="username"
              placeholder="name@example.com"
              required
          /></label>
          <label v-if="mode === '비밀번호 찾기'">복구 코드<input v-model="code" required /></label>
          <label
            >{{ mode === '비밀번호 찾기' ? '새 비밀번호' : '비밀번호'
            }}<input
              v-model="password"
              type="password"
              :autocomplete="mode === '로그인' ? 'current-password' : 'new-password'"
              minlength="8"
              required
          /></label>
          <button class="submit" :disabled="busy">
            {{ mode === '비밀번호 찾기' ? '비밀번호 재설정' : mode }}
          </button>
        </form>
        <button
          v-if="!member && mode === '로그인'"
          class="forgot"
          @click="setMode('비밀번호 찾기')"
        >
          비밀번호 찾기
        </button>

        <button v-if="!member" type="button" class="forgot" :disabled="busy" @click="setMode(null)">
          다른 방법으로 로그인
        </button>
      </template>
      <p v-if="message" class="feedback" role="status">{{ message }}</p>
    </div>
  </section>
</template>

<script setup>
import { ref, onMounted, computed } from 'vue'
import { travelApi } from '@/services/travelApi'
import { useRoute, useRouter } from 'vue-router'
import { useRoomSession } from '@/stores/roomSession'
import GoogleSignIn from './GoogleSignIn.vue'
import { returnPath } from '@/router/access'
import { bindLoginDraft } from '@/services/loginDraft'
const route = useRoute(),
  router = useRouter()
const account = useRoomSession()
const member = computed({ get: () => account.member, set: (value) => account.setMember(value) }),
  mode = ref(
    ['회원가입', '비밀번호 찾기'].includes(route.query.mode) ? route.query.mode : '로그인',
  ),
  email = ref(''),
  password = ref(''),
  name = ref(''),
  code = ref(''),
  issued = ref(''),
  message = ref(''),
  busy = ref(false)
const pendingGoogle = ref(null)
const emailOpen = ref(['회원가입', '비밀번호 찾기'].includes(route.query.mode))
const api = travelApi.request
onMounted(async () => {
  try {
    const restored = await account.restore()
    if (restored) name.value = restored.name
  } catch (e) {
    if (e.status !== 401) message.value = e.message
  }
})
async function run(action, credential) {
  if (busy.value) return
  busy.value = true
  message.value = ''
  try {
    if (action === '로그인' || action === 'Google') {
      member.value =
        action === 'Google'
          ? await api('/session/google', 'POST', {
              credential,
              password: pendingGoogle.value ? password.value : undefined,
            })
          : await api('/session', 'POST', { email: email.value, password: password.value })
      pendingGoogle.value = null
      name.value = member.value.name
      if (route.query.next) {
        const next = returnPath(router, route.query.next)
        bindLoginDraft(next, member.value.id)
        await router.replace(next)
      }
    }
    if (action === '회원가입' || action === '비밀번호 찾기') {
      const path = action === '회원가입' ? '/members' : '/password/reset'
      const result = await api(path, 'POST', {
        email: email.value,
        password: password.value,
        name: name.value,
        recoveryCode: code.value,
      })
      issued.value = result.recoveryCode
      mode.value = '로그인'
      message.value = '로그인해 주세요.'
    }
    if (action === '수정') {
      member.value = await api('/members/me', 'PUT', { name: name.value })
      message.value = '이름을 변경했습니다.'
    }
    if (action === '탈퇴' || action === '로그아웃') {
      await api(action === '탈퇴' ? '/members/me' : '/session', 'DELETE')
      member.value = null
      emailOpen.value = false
      issued.value = ''
      mode.value = '로그인'
      if (action === '탈퇴') message.value = '회원 탈퇴가 완료됐어요.'
    }
    password.value = ''
    code.value = ''
  } catch (e) {
    if (action === 'Google') {
      password.value = ''
      if (e.status === 428) {
        pendingGoogle.value = credential
        return
      }
      if (e.status !== 403) pendingGoogle.value = null
    }
    message.value = e.message
  } finally {
    busy.value = false
  }
}
function withdraw() {
  if (
    window.confirm(
      '개인 일정과 참여·투표 기록은 삭제됩니다. 동행인이 있는 여행방은 방장을 넘겨 공유 시간표를 보존하고, 혼자 있는 방은 삭제합니다. 남은 후보 제안은 익명으로 표시됩니다. 탈퇴할까요?',
    )
  )
    run('탈퇴')
}
function setMode(m) {
  pendingGoogle.value = null
  password.value = ''
  code.value = ''
  emailOpen.value = Boolean(m)
  mode.value = m || '로그인'
  message.value = ''
}
</script>

<style scoped>
.account-shell {
  display: grid;
  place-items: center;
  min-height: calc(100svh - 64px);
  padding-block: 32px;
}
.guest {
  min-height: 100svh;
  background: white;
}
.home-link {
  display: grid;
  place-items: center;
  margin: 0 auto 16px;
  width: 56px;
  height: 56px;
  border-radius: 16px;
  color: white;
  background: var(--color-primary);
}
.welcome {
  text-align: center;
}
.welcome h1 {
  font-size: clamp(21px, 6.6vw, 28px);
  font-weight: 750;
  letter-spacing: -0.045em;
  margin-bottom: 16px;
  color: var(--color-heading);
}
.intro {
  font-size: clamp(16px, 4.5vw, 18px);
  line-height: 1.4;
  color: var(--ink-muted);
  letter-spacing: -0.025em;
}
.methods {
  display: grid;
  gap: 16px;
  margin-top: 32px;
  padding-top: 34px;
  background: linear-gradient(90deg, transparent, #ededed, transparent) top / 100% 2px no-repeat;
}
.email-button {
  width: 100%;
  min-height: 50px;
  display: flex;
  align-items: center;
  justify-content: center;
  gap: 10px;
  font-size: 16px;
  color: var(--ink-muted);
  font-weight: 500;
  border: 1px solid var(--color-border);
  border-radius: 16px;
  background: white;
  box-shadow: 0 4px 7px #0000000a;
}
.email-button svg {
  color: var(--color-heading);
}
.email-button:hover {
  background: var(--cloud);
  border-color: #aaa;
}

.guest .account-card {
  width: min(100%, 380px);
  min-width: 0;
  /* padding: 0; */
  border: 0;
  box-shadow: none;
}
.feedback {
  margin-top: 1rem;
}
.account-card {
  width: min(100%, 27rem);
  padding: clamp(1.5rem, 4vw, 2.6rem);
  border: 1px solid var(--color-border);
  border-radius: 1.5rem;
  background: white;
  box-shadow: 0 12px 42px #2726510c;
}
h1 {
  text-align: center;
  font-size: 1.95rem;
  letter-spacing: -0.05em;
  margin: 0 0 1.6rem;
}
.account-tabs {
  display: grid;
  grid-template-columns: 1fr 1fr;
  background: var(--color-background-soft);
  padding: 0.25rem;
  border-radius: 0.8rem;
  margin-bottom: 1.5rem;
}
.account-tabs button {
  background: transparent;
  border: 0;
  border-radius: 0.6rem;
}
.account-tabs button[aria-pressed='true'] {
  background: white;
  color: var(--color-primary);
  font-weight: 700;
  box-shadow: 0 1px 5px #20204a16;
}
form {
  display: grid;
  gap: 1rem;
}
label {
  display: grid;
  gap: 0.35rem;
  font-weight: 600;
}
input {
  width: 100%;
  min-width: 0;
}
.submit {
  width: 100%;
  background: var(--color-primary);
  color: white;
  font-weight: 700;
  border: 0;
  margin-top: 0.4rem;
}
.forgot,
.account-links button {
  display: block;
  background: transparent;
  border: 0;
  color: var(--color-text);
  font-size: 0.88rem;
}
.forgot {
  margin: 0.65rem auto 0;
}
.account-links {
  display: flex;
  justify-content: space-between;
}
.feedback,
.recovery {
  margin-bottom: 1rem;
  padding: 0.75rem;
  border-radius: 0.6rem;
  background: var(--color-secondary);
}
.recovery strong {
  display: block;
  overflow-wrap: anywhere;
}
</style>
