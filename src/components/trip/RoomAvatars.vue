<script setup>
defineProps({ participants: Array })
</script>
<template>
  <span class="avatars" aria-hidden="true"
    ><i v-for="p in participants.slice(0, 3)" :key="p.userId">{{
      Array.from(p.name || '여')[0]
    }}</i></span
  >
</template>
<style scoped>
.avatars {
  display: inline-flex;
  vertical-align: middle;
  padding-left: 5px;
}
.avatars i {
  display: grid;
  place-items: center;
  width: 1.65rem;
  height: 1.65rem;
  border-radius: 50%;
  border: 2px solid var(--color-background);
  background: var(--color-secondary);
  color: var(--color-primary);
  margin-left: -5px;
  font-size: 0.74rem;
  font-style: normal;
  font-weight: 700;
}
</style>
