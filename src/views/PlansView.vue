<script setup lang="ts">
import { computed, ref } from 'vue'
import type { PlanKind } from '@/types'
import { useCurrentTrip } from '@/composables/useCurrentTrip'
import { usePlansStore } from '@/stores/plans'
import { useRatesStore } from '@/stores/rates'
import { openEstimates, planProgress, PRIORITIES } from '@/services/plans'
import { convertAmount } from '@/services/conversion'
import { formatMoney, formatPercent } from '@/services/money'
import AppIcon from '@/components/ui/AppIcon.vue'
import EmptyState from '@/components/ui/EmptyState.vue'
import SegmentedControl from '@/components/ui/SegmentedControl.vue'
import PlanQuickAdd from '@/components/plans/PlanQuickAdd.vue'
import PlanRow from '@/components/plans/PlanRow.vue'

const { trip } = useCurrentTrip()
const plans = usePlansStore()
const rates = useRatesStore()

const filter = ref<'all' | PlanKind>('all')
const showDone = ref(true)

const all = computed(() => plans.current)
const visible = computed(() => (filter.value === 'all' ? all.value : all.value.filter((p) => p.kind === filter.value)))
const open = computed(() => visible.value.filter((p) => !p.done))
const done = computed(() => visible.value.filter((p) => p.done))
const groups = computed(() =>
  PRIORITIES.map((pr) => ({ ...pr, items: open.value.filter((p) => p.priority === pr.id) })).filter((g) => g.items.length),
)

const progress = computed(() => planProgress(visible.value))
const kindStats = (kind: PlanKind) => {
  const list = all.value.filter((p) => p.kind === kind)
  return { ...planProgress(list), open: list.filter((p) => !p.done).length }
}
const buy = computed(() => kindStats('buy'))
const visit = computed(() => kindStats('visit'))

/** Still-to-buy estimate, in each estimate currency plus ≈ the budget currency. */
const shoppingEstimate = computed(() =>
  openEstimates(all.value.filter((p) => p.kind === 'buy')).map((e) => {
    const r = e.currency === trip.value.currency ? null : rates.tripRate(trip.value.currency, e.currency)
    return {
      text: formatMoney(e.total, e.currency),
      home: r ? formatMoney(convertAmount(e.total, 1 / r.rate, trip.value.currency), trip.value.currency) : null,
    }
  }),
)
</script>

<template>
  <div class="space-y-5">
    <div>
      <p class="eyebrow">{{ trip.destination || trip.name }}</p>
      <h1 class="mt-1 text-2xl font-semibold tracking-tight">Plans</h1>
      <p class="mt-0.5 text-sm text-muted">Things to buy and places to see, so nothing gets forgotten.</p>
    </div>

    <!-- Progress overview -->
    <div class="grid grid-cols-2 gap-3 lg:grid-cols-3">
      <section class="card col-span-2 p-5 lg:col-span-1" data-tour="plans-progress">
        <div class="flex items-end justify-between">
          <div>
            <p class="text-xs font-medium text-muted">Checked off</p>
            <p class="num mt-1 text-3xl font-semibold tracking-tight">
              {{ progress.done }}<span class="text-lg text-muted"> / {{ progress.total }}</span>
            </p>
          </div>
          <p class="num text-sm font-semibold text-lime">{{ formatPercent(progress.ratio) }}</p>
        </div>
        <div class="mt-3 h-2 overflow-hidden rounded-full bg-midnight">
          <div class="h-full rounded-full bg-gradient-to-r from-electric to-lime transition-[width] duration-500" :style="{ width: `${progress.ratio * 100}%` }" />
        </div>
      </section>
      <button type="button" class="card p-4 text-left transition-colors hover:border-muted/40" @click="filter = 'buy'">
        <span class="flex size-9 items-center justify-center rounded-xl bg-[#f2a65a]/15 text-[#f2a65a]"><AppIcon name="bag" /></span>
        <p class="mt-3 text-sm font-semibold">To buy</p>
        <p class="num text-xs text-muted">{{ buy.open }} left · {{ buy.done }} bought</p>
        <p v-for="(e, i) in shoppingEstimate" :key="i" class="num mt-1 text-xs text-cloud/80">
          ≈ {{ e.text }}<template v-if="e.home"> · {{ e.home }}</template>
        </p>
      </button>
      <button type="button" class="card p-4 text-left transition-colors hover:border-muted/40" @click="filter = 'visit'">
        <span class="flex size-9 items-center justify-center rounded-xl bg-electric/15 text-electric"><AppIcon name="map" /></span>
        <p class="mt-3 text-sm font-semibold">To visit & do</p>
        <p class="num text-xs text-muted">{{ visit.open }} left · {{ visit.done }} done</p>
      </button>
    </div>

    <!-- Quick add -->
    <section class="card p-4 sm:p-5">
      <PlanQuickAdd data-tour="plans-add" :trip="trip" :kind="filter === 'all' ? undefined : filter" />
    </section>

    <!-- List -->
    <section class="card p-2 sm:p-3" data-tour="plans-list">
      <div class="flex items-center justify-between px-2 pt-1 pb-2">
        <SegmentedControl
          v-model="filter"
          size="sm"
          label="Show"
          :options="[
            { value: 'all', label: 'All' },
            { value: 'buy', label: 'To buy' },
            { value: 'visit', label: 'To visit' },
          ]"
        />
      </div>

      <EmptyState
        v-if="!visible.length"
        icon="checklist"
        title="Nothing planned yet"
        description="Add what you want to buy and the places you don't want to miss. Mark them Must so they stay on top."
      />

      <template v-else>
        <p v-if="!open.length" class="px-3 py-6 text-center text-sm text-lime">All done here. Enjoy the trip!</p>
        <div v-for="g in groups" :key="g.id" class="mt-2">
          <h3 class="px-3 pb-1 text-xs font-semibold text-muted">{{ g.label }} · {{ g.items.length }}</h3>
          <PlanRow v-for="p in g.items" :key="p.id" :plan="p" />
        </div>

        <div v-if="done.length" class="mt-3 border-t border-line pt-2">
          <button type="button" class="flex w-full items-center justify-between px-3 py-2 text-xs font-semibold text-muted hover:text-cloud" :aria-expanded="showDone" @click="showDone = !showDone">
            Done · {{ done.length }}
            <AppIcon name="chevronDown" :size="16" class="transition-transform" :class="{ 'rotate-180': showDone }" />
          </button>
          <template v-if="showDone">
            <PlanRow v-for="p in done" :key="p.id" :plan="p" />
          </template>
        </div>
      </template>
    </section>
  </div>
</template>
