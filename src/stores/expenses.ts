import { defineStore } from 'pinia'
import { computed, ref } from 'vue'
import { expenseRepo } from '@/db/repositories'
import { buildExpense, settlePendingExpense, validateExpenseInput } from '@/services/expenses'
import { sortByDateDesc } from '@/services/reports'
import type { Expense, ExpenseInput, OnlineRateSnapshot } from '@/types'
import { useSettingsStore } from './settings'

export const useExpensesStore = defineStore('expenses', () => {
  const expenses = ref<Expense[]>([])
  const settings = useSettingsStore()

  /** Expenses of the selected trip, newest first. */
  const current = computed(() =>
    sortByDateDesc(expenses.value.filter((e) => e.tripId === settings.currentTripId)),
  )

  /** Expenses of the selected trip saved offline and still waiting for the live online rate. */
  const currentPending = computed(() => current.value.filter((e) => e.ratePending))
  const hasPending = computed(() => expenses.value.some((e) => e.ratePending))

  function forTrip(tripId: string) {
    return expenses.value.filter((e) => e.tripId === tripId)
  }

  function byId(id: string) {
    return expenses.value.find((e) => e.id === id) ?? null
  }

  async function load() {
    expenses.value = await expenseRepo.all()
  }

  async function addExpense(input: ExpenseInput): Promise<Expense> {
    const check = validateExpenseInput(input)
    if (!check.ok) throw new Error(Object.values(check.errors)[0])
    const expense = buildExpense(input)
    await expenseRepo.put(expense)
    expenses.value.push(expense)
    return expense
  }

  async function updateExpense(id: string, input: ExpenseInput): Promise<Expense> {
    const existing = byId(id)
    if (!existing) throw new Error('Expense not found.')
    const check = validateExpenseInput(input)
    if (!check.ok) throw new Error(Object.values(check.errors)[0])
    const expense = buildExpense(input, existing)
    await expenseRepo.put(expense)
    expenses.value = expenses.value.map((e) => (e.id === id ? expense : e))
    return expense
  }

  /** Re-convert every offline expense with a freshly downloaded online snapshot. Returns how many changed. */
  async function settlePendingRates(snapshot: OnlineRateSnapshot): Promise<number> {
    const settled = expenses.value.map((e) => settlePendingExpense(e, snapshot)).filter((e): e is Expense => e !== null)
    if (!settled.length) return 0
    await expenseRepo.putMany(settled)
    const byNewId = new Map(settled.map((e) => [e.id, e]))
    expenses.value = expenses.value.map((e) => byNewId.get(e.id) ?? e)
    return settled.length
  }

  async function deleteExpense(id: string) {
    await expenseRepo.remove(id)
    expenses.value = expenses.value.filter((e) => e.id !== id)
  }

  async function removeSampleExpenses() {
    const sample = expenses.value.filter((e) => e.isSample)
    for (const e of sample) await expenseRepo.remove(e.id)
    expenses.value = expenses.value.filter((e) => !e.isSample)
  }

  function addToMemory(list: Expense[]) {
    expenses.value.push(...list)
  }

  function dropTripFromMemory(tripId: string) {
    expenses.value = expenses.value.filter((e) => e.tripId !== tripId)
  }

  return {
    expenses,
    current,
    currentPending,
    hasPending,
    forTrip,
    byId,
    load,
    addExpense,
    updateExpense,
    deleteExpense,
    settlePendingRates,
    removeSampleExpenses,
    addToMemory,
    dropTripFromMemory,
  }
})
