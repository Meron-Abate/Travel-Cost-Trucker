<script setup lang="ts">
import { computed, ref } from 'vue'
import { useRouter } from 'vue-router'
import { useCoach } from '@/composables/useCoach'
import { useTripsStore } from '@/stores/trips'
import { useUiStore } from '@/stores/ui'
import { formatMoney } from '@/services/money'

const whole = (v: number, c: string) => formatMoney(v, c).replace(/[.,]00$/, '')
import type { CoachTip, TipTone } from '@/services/coach'
import AppIcon from '@/components/ui/AppIcon.vue'
import SparkLine from '@/components/ui/SparkLine.vue'
import { useCurrentTrip } from '@/composables/useCurrentTrip'
import { addDays, toDateKey } from '@/services/dates'
import type { IconName } from '@/components/ui/icons'

const { enabled, tips } = useCoach()
const trips = useTripsStore()
const ui = useUiStore()
const router = useRouter()
const { trip, expenses } = useCurrentTrip()

/** The coach's forecast as a pill: "+20%" = a fifth of the budget left at the end. */
function marginPill(tip: CoachTip) {
  if (tip.margin === undefined) return null
  const pct = Math.round(tip.margin * 100)
  return {
    under: pct >= 0,
    label: `${pct >= 0 ? '+' : '−'}${Math.abs(pct)}%`,
    title: pct >= 0 ? `Forecast: ${pct}% of the budget left at the end` : `Forecast: ${-pct}% over the budget`,
  }
}

/** Daily spending for the last 7 trip days, for the sparkline. */
const lastDays = computed(() => {
  const t = trip.value
  const end = toDateKey() < t.endDate ? toDateKey() : t.endDate
  if (end < t.startDate) return []
  const days: string[] = []
  for (let d = end; d >= t.startDate && days.length < 7; d = addDays(d, -1)) days.unshift(d)
  return days.map((d) =>
    expenses.value.filter((e) => e.dateTime.startsWith(d) && e.convertedCurrency === t.currency).reduce((n, e) => n + e.convertedAmount, 0),
  )
})
const expanded = ref(false)

const shown = computed(() => (expanded.value ? tips.value : tips.value.slice(0, 2)))
const hidden = computed(() => tips.value.length - shown.value.length)

const TONE: Record<TipTone, { icon: IconName; color: string; ring: string }> = {
  alert: { icon: 'alert', color: 'text-danger', ring: 'bg-danger/10' },
  warn: { icon: 'alert', color: 'text-warn', ring: 'bg-warn/10' },
  info: { icon: 'lightbulb', color: 'text-electric', ring: 'bg-electric/10' },
  good: { icon: 'check', color: 'text-lime', ring: 'bg-lime/12' },
}

async function act(tip: CoachTip) {
  const trip = trips.currentTrip
  if (!trip) return
  if (tip.action === 'plans') {
    void router.push('/plans')
    return
  }
  if (tip.action !== 'raise-budget') return
  if (!tip.suggestedBudget) {
    ui.openTripEditor(trip.id)
    return
  }
  const ok = await ui.confirm({
    title: 'Raise the budget?',
    message: `Change the budget of "${trip.name}" from ${formatMoney(trip.budget, trip.currency)} to ${whole(tip.suggestedBudget, trip.currency)}. You can change it again any time in the trip settings.`,
    confirmLabel: 'Raise budget',
  })
  if (!ok) return
  const { id: _id, createdAt: _c, updatedAt: _u, ...input } = trip
  try {
    await trips.updateTrip(trip.id, { ...input, budget: tip.suggestedBudget })
    ui.toast(`Budget is now ${whole(tip.suggestedBudget, trip.currency)}`)
  } catch (err) {
    ui.toast(err instanceof Error ? err.message : 'Could not change the budget.', 'error')
  }
}

function actionLabel(tip: CoachTip): string | null {
  if (tip.action === 'plans') return 'Open plans'
  if (tip.action === 'raise-budget') {
    const trip = trips.currentTrip
    return tip.suggestedBudget && trip ? `Raise budget to ${whole(tip.suggestedBudget, trip.currency)}` : 'Edit budget'
  }
  return null
}
</script>

<template>
  <section v-if="enabled && tips.length" class="card p-4 sm:p-5" aria-labelledby="coach-title">
    <div class="mb-3 flex items-center gap-3">
      <span class="flex size-10 shrink-0 items-center justify-center rounded-xl bg-lime/15 text-lime">
        <AppIcon name="barChart" :size="18" />
      </span>
      <div class="min-w-0 flex-1">
        <h2 id="coach-title" class="text-sm font-semibold">Budget coach</h2>
        <p class="text-[11px] text-muted">From your own numbers · works offline</p>
      </div>
      <button
        v-if="hidden > 0 || expanded"
        type="button"
        class="flex shrink-0 items-center gap-1 text-xs font-medium text-cloud/80 hover:text-cloud"
        :aria-expanded="expanded"
        @click="expanded = !expanded"
      >
        {{ expanded ? 'Show less' : `See all ${tips.length}` }} <AppIcon name="arrowRight" :size="14" :class="{ '-rotate-90': expanded }" />
      </button>
    </div>

    <ul class="space-y-2.5">
      <li v-for="(tip, i) in shown" :key="tip.id" class="flex gap-3 rounded-2xl border border-white/[0.05] bg-midnight/45 p-3">
        <span
          class="mt-0.5 flex size-9 shrink-0 items-center justify-center rounded-xl"
          :class="i === 0 && tip.tone === 'good' ? 'bg-warn/15 text-warn' : [TONE[tip.tone].ring, TONE[tip.tone].color]"
        >
          <AppIcon :name="i === 0 && tip.tone === 'good' ? 'lightbulb' : TONE[tip.tone].icon" :size="17" />
        </span>
        <div class="min-w-0 flex-1">
          <p class="text-sm font-semibold" :class="tip.tone === 'alert' ? 'text-danger' : ''">{{ tip.title }}</p>
          <p class="num mt-0.5 text-[13px] leading-relaxed text-cloud/80">{{ tip.body }}</p>
          <button
            v-if="actionLabel(tip)"
            type="button"
            class="mt-2 text-xs font-semibold text-electric hover:text-cloud"
            @click="act(tip)"
          >
            {{ actionLabel(tip) }} →
          </button>
        </div>
        <!-- Pace and the last days' spending, next to the headline -->
        <div v-if="i === 0 && marginPill(tip)" class="hidden shrink-0 flex-col items-end justify-center gap-2 min-[420px]:flex">
          <span
            class="num rounded-full px-2.5 py-1 text-xs font-bold"
            :class="marginPill(tip)!.under ? 'bg-lime/15 text-lime' : 'bg-warn/15 text-warn'"
            :title="marginPill(tip)!.title"
          >
            {{ marginPill(tip)!.label }}
          </span>
          <SparkLine v-if="lastDays.length > 1" :values="lastDays" :class="marginPill(tip)!.under ? 'text-lime' : 'text-warn'" />
        </div>
      </li>
    </ul>
  </section>
</template>
