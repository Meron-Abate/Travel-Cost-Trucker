import { computed } from 'vue'
import { useTripsStore } from '@/stores/trips'
import { useExpensesStore } from '@/stores/expenses'
import { usePlansStore } from '@/stores/plans'
import { useRatesStore } from '@/stores/rates'
import { useSettingsStore } from '@/stores/settings'
import { coachTips, type CoachTip } from '@/services/coach'
import { toDateKey } from '@/services/dates'
import type { CurrencyCode } from '@/types'

/** Budget coach tips for the selected trip (empty when the coach is switched off). */
export function useCoach() {
  const trips = useTripsStore()
  const expenses = useExpensesStore()
  const plans = usePlansStore()
  const rates = useRatesStore()
  const settings = useSettingsStore()

  const enabled = computed(() => settings.settings.coach !== false)

  const tips = computed<CoachTip[]>(() => {
    const trip = trips.currentTrip
    if (!trip || !enabled.value) return []
    const home = trip.currency
    const toHome = (amount: number, currency: CurrencyCode) => {
      if (currency === home) return amount
      const r = rates.bestRate(currency, home)
      return r ? amount * r.rate : null
    }
    const local = trip.localCurrency
    const homeToLocal = local && local !== home ? (rates.tripRate(home, local)?.rate ?? null) : null
    return coachTips({ trip, expenses: expenses.current, plans: plans.current, today: toDateKey(), toHome, homeToLocal })
  })

  return { enabled, tips }
}
