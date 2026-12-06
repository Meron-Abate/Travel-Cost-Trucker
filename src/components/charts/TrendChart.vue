<script setup lang="ts">
import { computed, ref } from 'vue'
import { useElementWidth } from '@/composables/useElementWidth'
import { formatCompactNumber, formatMoney, formatPercent } from '@/services/money'
import { formatDay, formatShortDate } from '@/services/dates'
import { labelStep, niceMax } from './scale'

/** Cumulative spending (one line) against the trip budget (a reference line). Single y-axis. */
const props = withDefaults(
  defineProps<{ data: { date: string; total: number }[]; budget: number; currency: string; height?: number }>(),
  { height: 220 },
)

const el = ref<HTMLElement | null>(null)
const width = useElementWidth(el)
const hover = ref<number | null>(null)

const pad = { top: 14, right: 24, bottom: 26, left: 44 }
const plotW = computed(() => Math.max(1, width.value - pad.left - pad.right))
const plotH = computed(() => props.height - pad.top - pad.bottom)
const yMax = computed(() => niceMax(Math.max(props.budget, ...props.data.map((d) => d.total)) * 1.05))
const n = computed(() => Math.max(1, props.data.length))
const x = (i: number) => pad.left + (n.value === 1 ? plotW.value / 2 : (i / (n.value - 1)) * plotW.value)
const y = (v: number) => pad.top + plotH.value - (v / yMax.value) * plotH.value
const ticks = computed(() => [0, yMax.value / 2, yMax.value])
const step = computed(() => labelStep(props.data.length, plotW.value))

const linePath = computed(() => props.data.map((d, i) => `${i ? 'L' : 'M'}${x(i)},${y(d.total)}`).join(' '))
const areaPath = computed(() =>
  props.data.length
    ? `${linePath.value} L${x(props.data.length - 1)},${y(0)} L${x(0)},${y(0)} Z`
    : '',
)

function onMove(e: MouseEvent | TouchEvent) {
  const rect = el.value?.getBoundingClientRect()
  if (!rect) return
  const clientX = 'touches' in e ? e.touches[0]?.clientX ?? 0 : e.clientX
  const rel = clientX - rect.left - pad.left
  const i = n.value === 1 ? 0 : Math.round((rel / plotW.value) * (n.value - 1))
  hover.value = Math.min(n.value - 1, Math.max(0, i))
}

const tip = computed(() => {
  if (hover.value === null) return null
  const d = props.data[hover.value]
  if (!d) return null
  return {
    ...d,
    cx: x(hover.value),
    cy: y(d.total),
    left: Math.min(Math.max(x(hover.value), 80), width.value - 80),
    share: props.budget > 0 ? d.total / props.budget : 0,
  }
})
</script>

<template>
  <div>
    <div class="mb-3 flex flex-wrap gap-4 text-xs text-muted" aria-hidden="true">
      <span class="flex items-center gap-1.5"><span class="h-0.5 w-4 rounded bg-accent" /> Spent to date</span>
      <span class="flex items-center gap-1.5">
        <span class="w-4 border-t-2 border-dashed border-electric" /> Budget {{ formatMoney(budget, currency) }}
      </span>
    </div>
    <div ref="el" class="relative select-none" @mousemove="onMove" @touchstart.passive="onMove" @touchmove.passive="onMove" @mouseleave="hover = null">
      <svg :width="width" :height="height" role="img" :aria-label="`Cumulative spending against a budget of ${formatMoney(budget, currency)}`">
        <g class="text-muted">
          <template v-for="t in ticks" :key="t">
            <line :x1="pad.left" :x2="width - pad.right" :y1="y(t)" :y2="y(t)" stroke="currentColor" stroke-opacity="0.15" />
            <text :x="pad.left - 8" :y="y(t) + 4" text-anchor="end" fill="currentColor" font-size="11">{{ formatCompactNumber(t) }}</text>
          </template>
          <text
            v-for="(d, i) in data.filter((_, i) => i % step === 0)"
            :key="d.date"
            :x="x(i * step)"
            :y="height - 8"
            text-anchor="middle"
            fill="currentColor"
            font-size="11"
          >
            {{ formatShortDate(d.date) }}
          </text>
        </g>
        <line
          v-if="budget > 0"
          :x1="pad.left"
          :x2="width - pad.right"
          :y1="y(budget)"
          :y2="y(budget)"
          stroke="var(--color-electric)"
          stroke-width="1.5"
          stroke-dasharray="5 4"
        />
        <path :d="areaPath" fill="var(--color-accent)" fill-opacity="0.08" />
        <path :d="linePath" fill="none" stroke="var(--color-accent)" stroke-width="2" stroke-linejoin="round" stroke-linecap="round" />
        <g v-if="tip">
          <line :x1="tip.cx" :x2="tip.cx" :y1="pad.top" :y2="pad.top + plotH" stroke="var(--color-cloud)" stroke-opacity="0.25" />
          <circle :cx="tip.cx" :cy="tip.cy" r="5" fill="var(--color-accent)" stroke="var(--color-navy)" stroke-width="2" />
        </g>
      </svg>
      <div
        v-if="tip"
        class="pointer-events-none absolute top-0 z-10 -translate-x-1/2 rounded-lg border border-line bg-midnight px-2.5 py-1.5 text-xs shadow-xl"
        :style="{ left: `${tip.left}px` }"
      >
        <p class="text-muted">{{ formatDay(tip.date) }}</p>
        <p class="num font-semibold">{{ formatMoney(tip.total, currency) }}</p>
        <p v-if="budget > 0" class="num text-muted">{{ formatPercent(tip.share) }} of budget</p>
      </div>
    </div>
  </div>
</template>
