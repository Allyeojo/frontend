<template>
  <section class="day1-hero">
    <h1>{{ title }}</h1>
    <p v-if="description">{{ description }}</p>
    <slot />
  </section>
</template>
<script setup>
defineProps({ title: { type: String, required: true }, description: { type: String, default: '' } })
</script>
