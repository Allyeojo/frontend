<template>
  <section class="page">
    <h1>{{ title }}</h1>
    <slot />
  </section>
</template>

<script setup>
defineProps({ title: { type: String, required: true } })
</script>

<style scoped>
.page {
  padding-block: var(--section-padding);
}

h1 {
  margin-bottom: var(--space-6);
  font-size: var(--page-title-size);
  font-weight: 700;
  letter-spacing: -0.06em;
}
</style>
