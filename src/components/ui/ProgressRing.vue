<script setup lang="ts">
import { computed } from 'vue'

/** Small circular progress, 0–1. */
const props = withDefaults(defineProps<{ value: number; size?: number; label?: string }>(), { size: 52 })
const r = 21
const c = 2 * Math.PI * r
const pct = computed(() => Math.round(Math.min(1, Math.max(0, props.value)) * 100))
</script>

<template>
  <div class="relative shrink-0" :style="{ width: `${size}px`, height: `${size}px` }" role="img" :aria-label="label ?? `${pct}%`">
    <svg viewBox="0 0 48 48" class="size-full -rotate-90">
      <circle cx="24" cy="24" :r="r" fill="none" stroke="currentColor" stroke-width="4.5" class="text-white/10" />
      <circle
        cx="24"
        cy="24"
        :r="r"
        fill="none"
        stroke="currentColor"
        stroke-width="4.5"
        stroke-linecap="round"
        class="text-lime transition-[stroke-dashoffset] duration-500"
        :stroke-dasharray="c"
        :stroke-dashoffset="c * (1 - pct / 100)"
      />
    </svg>
    <span class="num absolute inset-0 flex items-center justify-center text-[11px] font-bold">{{ pct }}%</span>
  </div>
</template>
