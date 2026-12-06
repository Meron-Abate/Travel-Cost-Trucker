<script setup lang="ts">
import { computed } from 'vue'
import { formatPercent } from '@/services/money'

const props = defineProps<{ utilization: number; label?: string }>()

const tone = computed(() => {
  if (props.utilization > 1) return { bar: 'bg-danger', text: 'text-danger', word: 'Over budget' }
  if (props.utilization >= 0.85) return { bar: 'bg-warn', text: 'text-warn', word: 'Nearly spent' }
  return { bar: 'bg-accent', text: 'text-lime', word: 'On track' }
})
const width = computed(() => `${Math.min(100, Math.max(0, props.utilization * 100))}%`)
</script>

<template>
  <div>
    <div
      class="h-2 overflow-hidden rounded-full bg-midnight"
      role="meter"
      :aria-label="label ?? 'Budget used'"
      aria-valuemin="0"
      aria-valuemax="100"
      :aria-valuenow="Math.round(utilization * 100)"
    >
      <div class="h-full rounded-full transition-[width] duration-500" :class="tone.bar" :style="{ width }" />
    </div>
    <div class="mt-2 flex justify-between text-xs">
      <span class="font-medium" :class="tone.text">{{ tone.word }}</span>
      <span class="num text-muted">{{ formatPercent(utilization) }} used</span>
    </div>
  </div>
</template>
