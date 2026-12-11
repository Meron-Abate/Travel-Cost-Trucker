<script setup lang="ts">
import { computed, ref } from 'vue'
import { useUiStore } from '@/stores/ui'
import { useTripsStore } from '@/stores/trips'
import { useExpensesStore } from '@/stores/expenses'
import { useRatesStore } from '@/stores/rates'
import type { CurrencyCode, ExpenseInput } from '@/types'
import { formatMoney } from '@/services/money'
import { receiptRepo } from '@/db/repositories'
import { syncPendingRates } from '@/services/pendingRateSync'
import { newWarnings } from '@/services/coach'
import { useCoach } from '@/composables/useCoach'
import { useNewExpense } from '@/composables/useNewExpense'
import AppModal from '@/components/ui/AppModal.vue'
import ExpenseForm from './ExpenseForm.vue'

const ui = useUiStore()
const trips = useTripsStore()
const expenses = useExpensesStore()
const rates = useRatesStore()
const busy = ref(false)
const coach = useCoach()
const recorder = useNewExpense()

const sheet = computed(() => ui.expenseSheet)
const existing = computed(() => (sheet.value.editingId ? expenses.byId(sheet.value.editingId) : null))
const trip = computed(() => (existing.value ? trips.trips.find((t) => t.id === existing.value!.tripId) : trips.currentTrip) ?? null)

async function submit(
  input: ExpenseInput,
  custom: { from: CurrencyCode; to: CurrencyCode; rate: number } | null,
  receipt: Blob | null | undefined,
) {
  busy.value = true
  try {
    if (custom) await rates.saveCustomRate(custom.from, custom.to, custom.rate)
    const tipsBefore = coach.tips.value
    const wasEditing = !!existing.value
    // A new purchase that matches an open plan ("PC" ↔ plan "Gaming PC") is linked to it.
    const plan = !wasEditing && trip.value ? recorder.planFor(trip.value, input.description) : null
    if (plan) input = { ...input, planId: plan.id }
    let saved = existing.value
      ? await expenses.updateExpense(existing.value.id, input)
      : await expenses.addExpense(input)
    if (receipt instanceof Blob) {
      try {
        await receiptRepo.put(saved.id, saved.tripId, receipt)
      } catch {
        saved = await expenses.updateExpense(saved.id, { ...input, hasReceipt: false })
        ui.toast('The expense was saved, but the receipt photo could not be stored (device storage full?).', 'error')
      }
    } else if (receipt === null) {
      await receiptRepo.remove(saved.id)
    }
    ui.toast(`${wasEditing ? 'Updated' : 'Added'} ${saved.description} · ${recorder.savedAmount(saved)}`)
    ui.closeExpenseSheet()
    if (!wasEditing && trip.value) {
      // Ticks off a matched plan, warns about unplanned buys, or passes on a new coach warning.
      await recorder.afterSave(trip.value, saved, tipsBefore)
    } else {
      if (saved.ratePending) void syncPendingRates()
      const warning = newWarnings(tipsBefore, coach.tips.value)[0]
      if (warning) setTimeout(() => ui.toast(`${warning.title}. See Budget coach on Home for what to do.`, 'warn'), 600)
    }
  } catch (err) {
    ui.toast(err instanceof Error ? err.message : 'Could not save the expense.', 'error')
  } finally {
    busy.value = false
  }
}

async function remove() {
  const e = existing.value
  if (!e) return
  const ok = await ui.confirm({
    title: 'Delete expense?',
    message: `"${e.description}" (${formatMoney(e.amount, e.currency)}) will be permanently removed.`,
    confirmLabel: 'Delete',
    danger: true,
  })
  if (!ok) return
  await expenses.deleteExpense(e.id)
  ui.closeExpenseSheet()
  ui.toast('Expense deleted')
}
</script>

<template>
  <AppModal :open="sheet.open && !!trip" :title="existing ? 'Edit expense' : 'Add expense'" @close="ui.closeExpenseSheet()">
    <ExpenseForm
      v-if="trip && sheet.open"
      :key="sheet.key"
      :trip="trip"
      :existing="existing"
      :draft="sheet.draft"
      :last-expense="expenses.current[0] ?? null"
      :busy="busy"
      @submit="submit"
      @cancel="ui.closeExpenseSheet()"
      @delete="remove"
    />
  </AppModal>
</template>
