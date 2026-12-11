<script setup lang="ts">
import { computed } from 'vue'

/** Tiny trend line for a handful of values. */
const props = withDefaults(defineProps<{ values: number[]; width?: number; height?: number }>(), { width: 84, height: 28 })
const path = computed(() => {
  const v = props.values
  if (v.length < 2) return ''
  const max = Math.max(...v)
  const min = Math.min(...v)
  const span = max - min || 1
  const step = props.width / (v.length - 1)
  return v
    .map((y, i) => `${i ? 'L' : 'M'}${(i * step).toFixed(1)} ${(props.height - 3 - ((y - min) / span) * (props.height - 6)).toFixed(1)}`)
    .join(' ')
})
</script>

<template>
  <svg v-if="path" :width="width" :height="height" :viewBox="`0 0 ${width} ${height}`" fill="none" aria-hidden="true" class="overflow-visible">
    <path :d="path" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" />
  </svg>
</template>
