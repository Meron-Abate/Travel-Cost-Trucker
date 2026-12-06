<script setup lang="ts">
defineProps<{ label: string; value: string; hint?: string; tone?: 'default' | 'positive' | 'negative' }>()
</script>

<template>
  <div class="card p-4">
    <p class="text-xs font-medium text-muted">{{ label }}</p>
    <p
      class="num mt-1.5 truncate text-lg font-semibold tracking-tight sm:text-xl"
      :class="tone === 'negative' ? 'text-danger' : tone === 'positive' ? 'text-lime' : ''"
      :title="value"
    >
      {{ value }}
    </p>
    <p v-if="hint" class="num mt-1 truncate text-xs text-muted">{{ hint }}</p>
    <slot />
  </div>
</template>
