<template>
  <div>
    <a v-if="localLoginUrl" class="local-login" :href="localLoginUrl">
      localhost에서 Google로 계속하기
    </a>
    <div v-else-if="!error" ref="container" class="google-control" :aria-busy="loading"></div>
    <p v-else role="status">{{ error }}</p>
  </div>
</template>

<script setup>
import { onMounted, onBeforeUnmount, ref } from 'vue'
import { travelApi } from '@/services/travelApi'

const emit = defineEmits(['credential'])
const container = ref(null)
const error = ref('')
const loading = ref(true)
const localLoginUrl =
  import.meta.env.DEV && location.hostname === '127.0.0.1'
    ? location.href.replace(location.origin, `${location.protocol}//localhost:${location.port}`)
    : ''

function loadGoogle() {
  if (window.google?.accounts?.id) return Promise.resolve()
  return new Promise((resolve, reject) => {
    const script = document.createElement('script')
    script.src = 'https://accounts.google.com/gsi/client'
    script.async = true
    script.onload = resolve
    script.onerror = reject
    document.head.append(script)
  })
}

let observer
onBeforeUnmount(() => observer?.disconnect())

onMounted(async () => {
  if (localLoginUrl) return
  try {
    const { clientId } = await travelApi.request('/session/google')
    if (!clientId) {
      error.value = 'Google 로그인이 아직 설정되지 않았습니다. 이메일로 계속해 주세요.'
      return
    }
    await loadGoogle()
    if (!container.value) return
    const googleId = window.google.accounts.id
    googleId.initialize({
      client_id: clientId,
      callback: ({ credential }) => emit('credential', credential),
    })
    let width = 0
    function render() {
      const host = container.value
      if (!host || !host.clientWidth || width === host.clientWidth) return
      width = host.clientWidth
      googleId.renderButton(host, {
        theme: 'outline',
        size: 'large',
        text: 'continue_with',
        locale: 'ko',
        width: Math.min(width, 400),
      })
    }
    render()
    observer = new ResizeObserver(render)
    observer.observe(container.value)
  } catch {
    error.value = 'Google 로그인을 불러오지 못했습니다. 새로고침 후 다시 시도해 주세요.'
  } finally {
    loading.value = false
  }
})
</script>

<style scoped>
.google-control {
  min-height: 40px;
}
.local-login {
  display: block;
  text-align: center;
  color: var(--color-primary);
  padding: 0.65rem;
  border: 1px solid var(--color-border);
  border-radius: var(--radius-control);
}
p {
  font-size: 0.88rem;
}
</style>
