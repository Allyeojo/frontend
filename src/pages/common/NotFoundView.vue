<script setup>
import mascot from '@/assets/haru-swallow.png?inline'
import { computed } from 'vue'
import { useRoute, useRouter } from 'vue-router'
import { returnPath } from '@/router/access'
const route = useRoute(),
  router = useRouter()
const next = computed(() => returnPath(router, route.query.next))
function retry() {
  if (route.query.next && next.value !== route.fullPath) router.replace(next.value)
  else window.location.reload()
}
</script>
<template>
  <section class="access-panel">
    <img :src="mascot" alt="" width="156" />
    <h1>{{ route.meta.title }}</h1>
    <template v-if="route.name === 'login-required'">
      <p>로그인한 후 이 기능을 이용할 수 있습니다.</p>
      <RouterLink class="primary-link" :to="{ path: '/account', query: { next } }"
        >로그인하러 가기</RouterLink
      >
    </template>
    <template v-else>
      <p>
        {{
          route.name === 'forbidden'
            ? '이 기능을 이용할 권한이 없습니다.'
            : route.name === 'unavailable'
              ? '잠시 후 연결을 다시 시도해 주세요.'
              : '요청한 주소나 게시물을 찾을 수 없습니다.'
        }}
      </p>
    </template>
    <div class="state-actions">
      <RouterLink class="primary-link" to="/">홈으로 돌아가기</RouterLink
      ><button type="button" @click="retry">다시 불러오기</button>
    </div>
  </section>
</template>
<style scoped>
.access-panel {
  min-height: 65vh;
  display: grid;
  align-content: center;
  justify-items: center;
  gap: 1rem;
  text-align: center;
}
.access-panel h1 {
  font-size: clamp(1.6rem, 4vw, 2.4rem);
}
</style>
