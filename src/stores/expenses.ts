import { defineStore } from 'pinia'
import { computed, ref } from 'vue'
import { expenseRepo } from '@/db/repositories'
import { buildExpense, validateExpenseInput } from '@/services/expenses'
import { sortByDateDesc } from '@/services/reports'
import type { Expense, ExpenseInput } from '@/types'
import { useSettingsStore } from './settings'

export const useExpensesStore = defineStore('expenses', () => {
  const expenses = ref<Expense[]>([])
  const settings = useSettingsStore()

  /** Expenses of the selected trip, newest first. */
  const current = computed(() =>
    sortByDateDesc(expenses.value.filter((e) => e.tripId === settings.currentTripId)),
  )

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
    forTrip,
    byId,
    load,
    addExpense,
    updateExpense,
    deleteExpense,
    removeSampleExpenses,
    addToMemory,
    dropTripFromMemory,
  }
})
