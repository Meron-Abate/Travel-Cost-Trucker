import { computed } from 'vue'
import { useTripsStore } from '@/stores/trips'
import { useExpensesStore } from '@/stores/expenses'
import { budgetSummary } from '@/services/reports'
import { toDateKey } from '@/services/dates'

/**
 * The selected trip plus its expenses and budget figures. Views only render once
 * a trip exists (the router guarantees it), so `trip` is asserted non-null here.
 */
export function useCurrentTrip() {
  const trips = useTripsStore()
  const expenses = useExpensesStore()
  const trip = computed(() => trips.currentTrip!)
  const list = computed(() => expenses.current)
  const summary = computed(() => budgetSummary(trip.value, list.value, toDateKey()))
  return { trip, expenses: list, summary }
}
