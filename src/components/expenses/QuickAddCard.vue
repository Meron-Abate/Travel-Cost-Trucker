<script setup lang="ts">
import { computed, ref } from 'vue'
import { useTripsStore } from '@/stores/trips'
import { useExpensesStore } from '@/stores/expenses'
import { useUiStore } from '@/stores/ui'
import { useNewExpense } from '@/composables/useNewExpense'
import { parseQuickEntries, type QuickEntry } from '@/services/quickEntry'
import { categoryLabel } from '@/constants/categories'
import { convertAmount } from '@/services/conversion'
import { formatMoney } from '@/services/money'
import { toLocalDateTime } from '@/services/dates'
import type { CurrencyCode, ExpenseInput } from '@/types'
import AppIcon from '@/components/ui/AppIcon.vue'

/**
 * One line for travellers in a hurry: "mentos 20 aed", "taxi 35dh card, water 5".
 * Shows what it understood before saving; "Details" opens the full form pre-filled.
 */
const trips = useTripsStore()
const expenses = useExpensesStore()
const ui = useUiStore()
const recorder = useNewExpense()

const text = ref('')
const busy = ref(false)
const trip = computed(() => trips.currentTrip)
const defaultCurrency = computed<CurrencyCode>(
  () => expenses.current[0]?.currency ?? trip.value?.localCurrency ?? trip.value?.currency ?? 'USD',
)

const entries = computed(() => (text.value.trim() ? parseQuickEntries(text.value) : []))
const missingPrice = computed(() => entries.value.some((e) => e.amount === null))
const canSave = computed(() => entries.value.length > 0 && !missingPrice.value && !busy.value)

function currencyOf(e: QuickEntry): CurrencyCode {
  return e.currency ?? defaultCurrency.value
}

function preview(e: QuickEntry): string | null {
  if (e.amount === null || !trip.value) return null
  const cur = currencyOf(e)
  if (cur === trip.value.currency) return null
  const r = recorder.rateFor(cur, trip.value.currency)
  return r.rate > 0 ? `≈ ${formatMoney(convertAmount(e.amount, r.rate, trip.value.currency), trip.value.currency)}` : 'converted when online'
}

function toInput(e: QuickEntry): ExpenseInput {
  const t = trip.value!
  const currency = currencyOf(e)
  const category = e.category ?? 'other'
  const description = e.description || categoryLabel(category)
  const plan = recorder.planFor(t, description)
  return {
    tripId: t.id,
    description,
    amount: e.amount ?? 0,
    currency,
    category,
    dateTime: toLocalDateTime(),
    paymentMethod: e.paymentMethod ?? expenses.current[0]?.paymentMethod ?? 'cash',
    ...recorder.rateFor(currency, t.currency),
    convertedCurrency: t.currency,
    notes: '',
    hasReceipt: false,
    planId: plan?.id,
    isSample: t.isSample,
  }
}

async function save() {
  if (!canSave.value || !trip.value) return
  busy.value = true
  const t = trip.value
  try {
    const list = entries.value
    for (const e of list) {
      const before = recorder.snapshot()
      const saved = await expenses.addExpense(toInput(e))
      if (list.length === 1) ui.toast(`Added ${saved.description} · ${recorder.savedAmount(saved)}`)
      await recorder.afterSave(t, saved, before)
    }
    if (list.length > 1) ui.toast(`Added ${list.length} expenses`)
    text.value = ''
  } catch (err) {
    ui.toast(err instanceof Error ? err.message : 'Could not add the expense.', 'error')
  } finally {
    busy.value = false
  }
}

function details() {
  const e = entries.value[0]
  ui.openNewExpense(
    e
      ? {
          amount: e.amount ?? undefined,
          currency: currencyOf(e),
          description: e.description || undefined,
          category: e.category ?? undefined,
          paymentMethod: e.paymentMethod ?? undefined,
        }
      : null,
  )
  text.value = ''
}
</script>

<template>
  <section v-if="trip" class="card p-3 sm:p-4" aria-label="Quick add expense">
    <form class="flex gap-2" @submit.prevent="save">
      <label for="quick-add" class="sr-only">Quick add: what you bought and the price</label>
      <input
        id="quick-add"
        v-model="text"
        class="input min-w-0 flex-1"
        placeholder="Quick add: mentos 20 aed"
        autocomplete="off"
        autocapitalize="off"
        enterkeyhint="done"
      />
      <button type="submit" class="btn btn-primary shrink-0 px-3" :disabled="!canSave" aria-label="Add">
        <AppIcon name="plus" />
        <span class="hidden min-[380px]:inline">{{ entries.length > 1 ? `Add ${entries.length}` : 'Add' }}</span>
      </button>
    </form>

    <ul v-if="entries.length" class="mt-2.5 space-y-1.5">
      <li v-for="(e, i) in entries" :key="i" class="flex items-center gap-2 rounded-lg bg-midnight/50 px-3 py-2 text-sm">
        <div class="min-w-0 flex-1">
          <p class="truncate font-medium">{{ e.description || categoryLabel(e.category ?? 'other') }}</p>
          <p class="truncate text-xs text-muted">
            {{ categoryLabel(e.category ?? 'other') }}{{ e.paymentMethod ? ` · ${e.paymentMethod === 'card' ? 'Card' : e.paymentMethod === 'cash' ? 'Cash' : 'Transfer'}` : '' }}
          </p>
        </div>
        <div class="shrink-0 text-right">
          <p v-if="e.amount !== null" class="num font-semibold">{{ formatMoney(e.amount, currencyOf(e)) }}</p>
          <p v-else class="text-xs font-medium text-warn">Add a price</p>
          <p v-if="preview(e)" class="num text-xs text-muted">{{ preview(e) }}</p>
        </div>
      </li>
    </ul>
    <p v-if="entries.length" class="mt-2 flex items-center justify-between gap-2 text-xs text-muted">
      <span>{{ missingPrice ? 'Type a price, e.g. “water 5”.' : 'Press Enter to save. Separate items with commas.' }}</span>
      <button type="button" class="shrink-0 font-medium text-electric hover:text-cloud" @click="details">More details</button>
    </p>
  </section>
</template>
