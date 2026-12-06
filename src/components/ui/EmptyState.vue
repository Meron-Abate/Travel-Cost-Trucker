<script setup lang="ts">
import AppIcon from './AppIcon.vue'
import type { IconName } from './icons'

defineProps<{ icon: IconName; title: string; description?: string }>()
</script>

<template>
  <div class="flex flex-col items-center justify-center px-6 py-10 text-center">
    <div class="mb-3 flex size-11 items-center justify-center rounded-xl bg-navy-2 text-muted">
      <AppIcon :name="icon" :size="20" />
    </div>
    <p class="text-sm font-semibold">{{ title }}</p>
    <p v-if="description" class="mt-1 max-w-xs text-sm text-muted">{{ description }}</p>
    <div v-if="$slots.default" class="mt-4"><slot /></div>
  </div>
</template>
