<template>
  <a class="skip-link" href="#main-content">본문으로 이동</a>
  <AppHeader v-if="$route.path !== '/account' || account.member" />
  <main
    id="main-content"
    tabindex="-1"
    :class="{
      'page-inset': !['home', 'explore'].includes($route.name),
      'day1-scope': $route.meta.day1,
      'account-page': ['/login', '/register', '/forgot-password', '/reset-password'].includes(
        $route.path,
      ),
    }"
  >
    <RouterView v-slot="{ Component, route }">
      <Transition name="page" mode="out-in">
        <component :is="Component" :key="route.path" />
      </Transition>
    </RouterView>
  </main>
  <FloatingTravelChat v-if="$route.name !== 'trip-detail'" />
</template>

<script setup>
import { RouterView } from 'vue-router'
import AppHeader from './components/layout/AppHeader.vue'
import FloatingTravelChat from './components/layout/FloatingTravelChat.vue'
import { useRoomSession } from '@/stores/roomSession'
const account = useRoomSession()
</script>
