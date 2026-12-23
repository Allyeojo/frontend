<script setup>
import CreateRoom from '@/components/trip/CreateRoom.vue'
import PageHero from '@/components/layout/PageHero.vue'
</script>
<template>
  <PageHero
    title="새 여행방 만들기"
    description="여행방을 만든 사람이 방장이 됩니다."
  /><CreateRoom /><RouterLink class="text-button" to="/trips">목록으로</RouterLink>
</template>
