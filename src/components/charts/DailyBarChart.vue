<script setup lang="ts">
import { computed, ref } from 'vue'
import { useElementWidth } from '@/composables/useElementWidth'
import { formatCompactNumber, formatMoney } from '@/services/money'
import { formatDay, formatShortDate } from '@/services/dates'
import { labelStep, niceMax, roundedTopBar } from './scale'

const props = withDefaults(
  defineProps<{ data: { date: string; total: number; count: number }[]; currency: string; highlightDate?: string; height?: number }>(),
  { height: 200 },
)

const el = ref<HTMLElement | null>(null)
const width = useElementWidth(el)
const hover = ref<number | null>(null)

const pad = { top: 12, right: 4, bottom: 26, left: 44 }
const plotW = computed(() => Math.max(1, width.value - pad.left - pad.right))
const plotH = computed(() => props.height - pad.top - pad.bottom)
const yMax = computed(() => niceMax(Math.max(0, ...props.data.map((d) => d.total))))
const band = computed(() => plotW.value / Math.max(1, props.data.length))
const barW = computed(() => Math.max(2, Math.min(28, band.value * 0.68)))
const step = computed(() => labelStep(props.data.length, plotW.value))
const y = (v: number) => pad.top + plotH.value - (v / yMax.value) * plotH.value
const ticks = computed(() => [0, yMax.value / 2, yMax.value])

const bars = computed(() =>
  props.data.map((d, i) => {
    const h = (d.total / yMax.value) * plotH.value
    const x = pad.left + i * band.value + (band.value - barW.value) / 2
    return { ...d, i, x, path: roundedTopBar(x, pad.top + plotH.value - h, barW.value, h), cx: x + barW.value / 2 }
  }),
)

const tip = computed(() => {
  if (hover.value === null) return null
  const b = bars.value[hover.value]
  if (!b) return null
  const left = Math.min(Math.max(b.cx, 70), width.value - 70)
  return { ...b, left, top: Math.max(0, y(b.total) - 8) }
})
</script>

<template>
  <div ref="el" class="relative select-none" @mouseleave="hover = null">
    <svg :width="width" :height="height" role="img" :aria-label="`Daily spending in ${currency}`">
      <g class="text-muted">
        <template v-for="t in ticks" :key="t">
          <line :x1="pad.left" :x2="width - pad.right" :y1="y(t)" :y2="y(t)" stroke="currentColor" stroke-opacity="0.15" />
          <text :x="pad.left - 8" :y="y(t) + 4" text-anchor="end" fill="currentColor" font-size="11" class="num">
            {{ formatCompactNumber(t) }}
          </text>
        </template>
      </g>
      <g>
        <path
          v-for="b in bars"
          :key="b.date"
          :d="b.path"
          :fill="b.date === highlightDate ? 'var(--color-accent)' : 'var(--color-electric)'"
          :fill-opacity="hover === null || hover === b.i ? 1 : 0.45"
        />
      </g>
      <g class="text-muted">
        <text
          v-for="b in bars.filter((_, i) => i % step === 0)"
          :key="b.date"
          :x="b.cx"
          :y="height - 8"
          text-anchor="middle"
          fill="currentColor"
          font-size="11"
        >
          {{ formatShortDate(b.date) }}
        </text>
      </g>
      <!-- Hit targets: the full column, wider than the bar -->
      <rect
        v-for="b in bars"
        :key="`hit-${b.date}`"
        :x="pad.left + b.i * band"
        :y="pad.top"
        :width="band"
        :height="plotH"
        fill="transparent"
        @mouseenter="hover = b.i"
        @click="hover = b.i"
      />
    </svg>
    <div
      v-if="tip"
      class="pointer-events-none absolute z-10 -translate-x-1/2 -translate-y-full rounded-lg border border-line bg-midnight px-2.5 py-1.5 text-xs shadow-xl"
      :style="{ left: `${tip.left}px`, top: `${tip.top}px` }"
    >
      <p class="text-muted">{{ formatDay(tip.date) }}</p>
      <p class="num font-semibold">{{ formatMoney(tip.total, currency) }}</p>
      <p class="text-muted">{{ tip.count }} expense{{ tip.count === 1 ? '' : 's' }}</p>
    </div>
  </div>
</template>
