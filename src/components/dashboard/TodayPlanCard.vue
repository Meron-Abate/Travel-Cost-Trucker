<script setup lang="ts">
import { computed, ref } from 'vue'
import { useTripsStore } from '@/stores/trips'
import { usePlansStore } from '@/stores/plans'
import { useExpensesStore } from '@/stores/expenses'
import { useRatesStore } from '@/stores/rates'
import { useUiStore } from '@/stores/ui'
import { parseQuickEntries, planKindOf } from '@/services/quickEntry'
import { formatMoney } from '@/services/money'
import { toDateKey, tripStatus } from '@/services/dates'
import type { CurrencyCode, Expense, PlanItem } from '@/types'
import AppIcon from '@/components/ui/AppIcon.vue'
import ProgressRing from '@/components/ui/ProgressRing.vue'

/**
 * Morning planning: "pc 1000, perfume 300". Each line becomes a plan for today with a budget.
 * Purchases are matched to it automatically (see useNewExpense), and anything bought that is
 * not on the list is reported as unplanned.
 */
const trips = useTripsStore()
const plans = usePlansStore()
const expenses = useExpensesStore()
const rates = useRatesStore()
const ui = useUiStore()

const text = ref('')
const busy = ref(false)
const today = toDateKey()
const trip = computed(() => trips.currentTrip)
const show = computed(() => !!trip.value && tripStatus(trip.value) === 'active')
const items = computed(() => plans.current.filter((p) => p.plannedDate === today))
const doneCount = computed(() => items.value.filter((p) => p.done).length)
const doneShare = computed(() => (items.value.length ? doneCount.value / items.value.length : 0))
/** A photo for the place when we have one (only Dubai for now); otherwise the briefcase tile. */
const photo = computed(() => {
  const t = trip.value
  if (!t) return null
  return /dubai|emirates|uae/i.test(`${t.destination} ${t.name}`) || t.localCurrency === 'AED' ? '/images/dubai.webp' : null
})
const localCurrency = computed<CurrencyCode>(() => trip.value?.localCurrency ?? trip.value?.currency ?? 'USD')

const greeting = computed(() => {
  const h = new Date().getHours()
  return h < 12 ? 'Good morning' : h < 18 ? 'Good afternoon' : 'Good evening'
})

const whole = (v: number, c: string) => formatMoney(Math.abs(v) >= 100 ? Math.round(v) : v, c).replace(/[.,]00$/, '')

/** The expense that paid for a plan item, if any. */
function paidFor(p: PlanItem): Expense | null {
  return expenses.current.find((e) => e.planId === p.id) ?? null
}

function paidLine(p: PlanItem): { text: string; over: boolean } | null {
  const e = paidFor(p)
  if (!e) return null
  if (p.estimate === null || !p.estimateCurrency || e.currency !== p.estimateCurrency) {
    return { text: `paid ${whole(e.amount, e.currency)}`, over: false }
  }
  const diff = e.amount - p.estimate
  if (Math.abs(diff) < p.estimate * 0.01) return { text: `paid ${whole(e.amount, e.currency)} · on budget`, over: false }
  return {
    text: `paid ${whole(e.amount, e.currency)} · ${whole(Math.abs(diff), e.currency)} ${diff > 0 ? 'over' : 'under'}`,
    over: diff > 0,
  }
}

/** Totals in the destination currency, so they read like the prices in the shops. */
function toLocal(amount: number, currency: CurrencyCode): number | null {
  if (currency === localCurrency.value) return amount
  const r = rates.bestRate(currency, localCurrency.value)
  return r ? amount * r.rate : null
}

const planned = computed(() =>
  items.value.reduce((sum, p) => sum + (p.estimate !== null && p.estimateCurrency ? (toLocal(p.estimate, p.estimateCurrency) ?? 0) : 0), 0),
)
const unplanned = computed(() =>
  expenses.current
    .filter((e) => e.dateTime.startsWith(today) && !e.planId)
    .reduce((sum, e) => sum + (toLocal(e.amount, e.currency) ?? 0), 0),
)

async function add() {
  const t = trip.value
  const list = parseQuickEntries(text.value)
  if (!t || !list.length || busy.value) return
  busy.value = true
  try {
    for (const e of list) {
      await plans.addPlan({
        tripId: t.id,
        title: e.description || e.raw,
        kind: planKindOf(e),
        priority: 'must',
        estimate: e.amount,
        estimateCurrency: e.amount !== null ? (e.currency ?? localCurrency.value) : null,
        plannedDate: today,
        notes: '',
        isSample: t.isSample,
      })
    }
    text.value = ''
    ui.toast(list.length === 1 ? `Added to today's plan: ${list[0]!.description || list[0]!.raw}` : `Added ${list.length} things to today's plan`)
  } catch (err) {
    ui.toast(err instanceof Error ? err.message : 'Could not add it.', 'error')
  } finally {
    busy.value = false
  }
}

async function remove(p: PlanItem) {
  await plans.deletePlan(p.id)
}
</script>

<template>
  <section v-if="show" class="card p-4 sm:p-5" aria-labelledby="today-plan-title">
    <div class="mb-3 flex items-center gap-3">
      <img
        v-if="photo"
        :src="photo"
        alt=""
        decoding="async"
        class="size-10 shrink-0 rounded-full object-cover ring-2 ring-electric/40"
      />
      <span v-else class="tile-accent flex size-10 shrink-0 items-center justify-center rounded-xl">
        <AppIcon name="briefcase" :size="18" />
      </span>
      <div class="min-w-0 flex-1">
        <h2 id="today-plan-title" class="text-sm font-semibold">Today's plan</h2>
        <p class="text-[11px] text-muted">
          {{ items.length ? 'Buy these first. You will be warned if you get side-tracked.' : `${greeting}! What will you buy or do today?` }}
        </p>
      </div>
      <ProgressRing v-if="items.length" :value="doneShare" :label="`${doneCount} of ${items.length} done`" />
      <RouterLink to="/plans" class="flex shrink-0 items-center gap-1 text-xs font-medium text-cloud/80 hover:text-cloud">
        View all <AppIcon name="arrowRight" :size="14" />
      </RouterLink>
    </div>
    <ul v-if="items.length" class="mb-3 divide-y divide-line">
      <li v-for="p in items" :key="p.id" class="flex items-center gap-3 py-2">
        <button
          type="button"
          class="flex size-6 shrink-0 items-center justify-center rounded-full border"
          :class="p.done ? 'border-lime bg-lime text-ink' : 'border-line'"
          :aria-label="p.done ? `Mark ${p.title} as not done` : `Mark ${p.title} as done`"
          @click="plans.setDone(p.id, !p.done)"
        >
          <AppIcon v-if="p.done" name="check" :size="14" />
        </button>
        <div class="min-w-0 flex-1">
          <p class="truncate text-sm font-medium" :class="{ 'text-muted line-through': p.done }">{{ p.title }}</p>
          <p v-if="paidLine(p)" class="num text-xs" :class="paidLine(p)!.over ? 'text-warn' : 'text-lime'">{{ paidLine(p)!.text }}</p>
        </div>
        <span v-if="p.estimate !== null && p.estimateCurrency" class="num shrink-0 text-sm text-muted">
          {{ whole(p.estimate, p.estimateCurrency) }}
        </span>
        <button type="button" class="icon-btn size-8 shrink-0" :aria-label="`Remove ${p.title}`" @click="remove(p)">
          <AppIcon name="close" :size="14" />
        </button>
      </li>
    </ul>

    <form class="flex gap-2" @submit.prevent="add">
      <label for="today-plan-input" class="sr-only">Add to today's plan: what and your budget</label>
      <input
        id="today-plan-input"
        v-model="text"
        class="input min-w-0 flex-1"
        :placeholder="items.length ? 'Add another: perfume 300' : 'e.g. pc 1000, museum 149'"
        autocomplete="off"
        autocapitalize="off"
        enterkeyhint="done"
      />
      <button type="submit" class="btn btn-secondary shrink-0 px-3" :disabled="!text.trim() || busy" aria-label="Add to today's plan">
        <AppIcon name="plus" />
      </button>
    </form>

    <p v-if="items.length" class="num mt-3 flex flex-wrap justify-between gap-x-3 gap-y-1 text-xs text-muted">
      <span>Planned: <b class="text-cloud">{{ whole(planned, localCurrency) }}</b></span>
      <span :class="{ 'text-warn': unplanned > 0 && items.some((p) => !p.done) }">
        Unplanned today: <b>{{ whole(unplanned, localCurrency) }}</b>
      </span>
    </p>
  </section>
</template>
