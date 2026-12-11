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
import type { IconName } from '@/components/ui/icons'

const { enabled, tips } = useCoach()
const trips = useTripsStore()
const ui = useUiStore()
const router = useRouter()
const expanded = ref(false)

const shown = computed(() => (expanded.value ? tips.value : tips.value.slice(0, 3)))
const hidden = computed(() => tips.value.length - shown.value.length)

const TONE: Record<TipTone, { icon: IconName; color: string; ring: string }> = {
  alert: { icon: 'alert', color: 'text-danger', ring: 'bg-danger/10' },
  warn: { icon: 'alert', color: 'text-warn', ring: 'bg-warn/10' },
  info: { icon: 'sparkle', color: 'text-electric', ring: 'bg-electric/10' },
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
    <div class="mb-3 flex items-center gap-2.5">
      <span class="flex size-8 shrink-0 items-center justify-center rounded-lg bg-lime/12 text-lime">
        <AppIcon name="sparkle" :size="16" />
      </span>
      <div>
        <h2 id="coach-title" class="text-sm font-semibold">Budget coach</h2>
        <p class="text-[11px] text-muted">From your own numbers · works offline</p>
      </div>
    </div>

    <ul class="space-y-2.5">
      <li v-for="tip in shown" :key="tip.id" class="flex gap-3 rounded-xl bg-midnight/50 p-3">
        <span class="mt-0.5 flex size-7 shrink-0 items-center justify-center rounded-full" :class="[TONE[tip.tone].ring, TONE[tip.tone].color]">
          <AppIcon :name="TONE[tip.tone].icon" :size="15" />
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
      </li>
    </ul>

    <button
      v-if="hidden > 0 || expanded"
      type="button"
      class="mt-3 w-full text-center text-xs font-medium text-electric hover:text-cloud"
      @click="expanded = !expanded"
    >
      {{ expanded ? 'Show less' : `Show ${hidden} more tip${hidden === 1 ? '' : 's'}` }}
    </button>
  </section>
</template>
