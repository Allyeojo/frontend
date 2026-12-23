<template>
  <PageSection title="컬러 팔레트">
    <div class="palette">
      <article v-for="color in palette" :key="color.role" :class="color.role">
        <h2>{{ color.label }}</h2>
        <p class="hex">{{ color.hex }}</p>
        <BaseButton
          :variant="color.role === 'primary' ? 'secondary' : 'primary'"
          :aria-label="`${color.label} 코드 복사`"
          @click="copyColor(color.hex)"
          >코드 복사</BaseButton
        >
      </article>
    </div>
    <p role="status">{{ message }}</p>
  </PageSection>
</template>

<script setup>
import { ref } from 'vue'
import PageSection from '@/components/layout/PageSection.vue'
import BaseButton from '@/components/common/BaseButton.vue'

const colors = [
  { role: 'primary', label: '프라이머리 컬러' },
  { role: 'secondary', label: '서브 컬러' },
]
const tokens = getComputedStyle(document.documentElement)
const palette = colors.map((color) => ({
  ...color,
  hex: tokens.getPropertyValue(`--color-${color.role}`).trim().toUpperCase(),
}))
const message = ref('')

async function copyColor(hex) {
  try {
    await navigator.clipboard.writeText(hex)
    message.value = `${hex} 복사했습니다.`
  } catch {
    message.value = `클립보드에 접근할 수 없습니다. 색상 코드 ${hex}를 직접 복사해 주세요.`
  }
}
</script>

<style scoped>
.palette {
  display: grid;
  grid-template-columns: 3fr 2fr;
  gap: var(--space-3);
  color: var(--color-on-brand);
}

article {
  display: grid;
  align-content: end;
  justify-items: start;
  min-height: clamp(11rem, 28vw, 19rem);
  padding: clamp(1.25rem, 3vw, 2rem);
  border-radius: var(--radius-card);
}

.primary {
  background: var(--color-primary);
}

.secondary {
  background: var(--color-secondary);
}

h2 {
  font-size: 1rem;
}

.hex {
  margin-bottom: var(--space-4);
  font-family: ui-monospace, monospace;
  font-size: clamp(1.75rem, 4vw, 3rem);
  line-height: 1.25;
}

[role='status'] {
  margin-top: var(--space-3);
}

@media (max-width: 600px) {
  .palette {
    grid-template-columns: 1fr;
  }
}
</style>
