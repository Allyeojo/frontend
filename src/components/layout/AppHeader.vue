<template>
  <header class="site-header">
    <RouterLink class="brand" to="/"><strong>어디갈래</strong></RouterLink>
    <nav aria-label="주 메뉴">
      <RouterLink to="/explore">여행 탐색</RouterLink>
      <RouterLink to="/my-trips" :class="{ current: $route.name === 'my-trip-detail' }"
        >내 여행</RouterLink
      >
      <RouterLink to="/trips">여행담</RouterLink>
      <RouterLink to="/qna" :class="{ current: $route.path.startsWith('/qna') }"
        >커뮤니티</RouterLink
      >
    </nav>
    <div class="utilities">
      <button class="account" to="/account" @click="login">
        {{ auth.member ? auth.member.name + ' · 내 계정' : '로그인' }}
      </button>
      <button v-if="auth.member" type="button" class="logout" :disabled="leaving" @click="logout">
        로그아웃
      </button>
    </div>
  </header>
  <p v-if="message" role="status">{{ message }}</p>
</template>
<script setup>
import TravelIcon from '../explore/TravelIcon.vue'
import { onMounted, ref } from 'vue'
import { useRouter } from 'vue-router'
import { useRoomSession } from '@/stores/roomSession'
const auth = useRoomSession(),
  router = useRouter(),
  leaving = ref(false),
  message = ref('')
onMounted(() =>
  auth.restore().catch((e) => {
    if (e.status !== 401) message.value = '계정 정보를 불러오지 못했습니다.'
  }),
)

const login = () => {
  router.push('/login')
}

async function logout() {
  leaving.value = true
  message.value = ''
  try {
    await auth.logout()
    await router.push('/')
  } catch {
    message.value = '로그아웃하지 못했습니다. 다시 시도해 주세요.'
  } finally {
    leaving.value = false
  }
}
</script>
<style scoped>
.site-header {
  position: sticky;
  top: 0;
  z-index: 20;
  display: grid;
  grid-template-columns: 1fr auto 1fr;
  align-items: center;
  height: 64px;
  width: 100%;
  margin-inline: auto;
  padding-inline: var(--page-gutter);
  border-bottom: 1px solid rgba(228, 228, 234, 0.72);
  background: rgba(255, 255, 255, 0.72);
  -webkit-backdrop-filter: blur(18px) saturate(180%);
  backdrop-filter: blur(18px) saturate(180%);
  box-shadow: 0 8px 24px rgba(35, 31, 69, 0.04);
  gap: 20px;
}
.brand,
.utilities,
nav,
.room {
  display: flex;
  align-items: center;
}
.site-header:has(~ main > .landing.roaming) {
  background: rgb(255 255 255 / 12%);
  -webkit-backdrop-filter: blur(3px);
  backdrop-filter: blur(3px);
}
.brand {
  gap: 10px;
  white-space: nowrap;
  width: max-content;
}
.brand strong {
  color: var(--color-primary);
  font-size: 1.55rem;
  font-weight: 800;
  letter-spacing: -0.065em;
  font-family: 'AvieSehyun', sans-serif;
}
.brand span {
  color: var(--color-border-hover);
}
.brand small {
  color: var(--color-text);
  font-size: 0.91rem;
  font-weight: 500;
}
nav {
  gap: 36px;
}
nav a {
  position: relative;
  line-height: 44px;
  color: var(--color-text);
  font-weight: 600;
  white-space: nowrap;
}
nav a:is(.router-link-active, .current) {
  color: var(--color-heading);
  font-weight: 740;
}
nav a:is(.router-link-active, .current)::after {
  content: '';
  position: absolute;
  bottom: 1px;
  left: 0;
  right: 0;
  height: 2px;
  background: var(--color-primary);
}
.utilities {
  justify-self: end;
  gap: 14px;
  font-size: 0.86rem;
}
.utilities a,
.utilities button {
  white-space: nowrap;
}
.logout,
.account {
  /* background: var(--color-primary); */
  border: 0;
  border-radius: 50px;
  /* color: #fff; */
  padding: 8px 12px;
}
.room {
  background: var(--color-secondary);
  color: var(--color-primary);
  gap: 7px;
  font-weight: 700;
  border: 1px solid var(--color-border);
  border-radius: var(--radius-control);
  padding: 7px 13px;
}
@media (min-width: 1025px) and (max-width: 1279px) {
  nav {
    gap: var(--space-4);
  }
}
@media (max-width: 800px), (min-width: 1025px) and (max-width: 1170px) {
  .site-header {
    height: auto;
    grid-template-columns: 1fr auto;
    gap: 2px 10px;
    padding-block: 12px 0;
  }
  .utilities {
    grid-area: 1/2;
    gap: 9px;
  }
  nav {
    grid-area: 2/1/3/3;
    flex-wrap: wrap;
    gap: 0 16px;
  }
  .brand small {
    font-size: 0.8rem;
  }
}
@media (max-width: 520px) {
  .brand {
    gap: 5px;
  }
  .brand small,
  .brand span {
    display: none;
  }
  .utilities {
    gap: 6px;
    min-width: 0;
  }
  .utilities a,
  .utilities .account {
    min-width: 0;
    overflow: hidden;
    text-overflow: ellipsis;
    white-space: nowrap;
  }
}
</style>
