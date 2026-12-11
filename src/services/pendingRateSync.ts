import { useExpensesStore } from '@/stores/expenses'
import { useRatesStore } from '@/stores/rates'
import { useUiStore } from '@/stores/ui'

const RETRY_MS = 5 * 60 * 1000
let running = false
let started = false

/**
 * Convert expenses that were saved offline once a live online rate can be downloaded.
 * `navigator.onLine` can be true on Wi-Fi without internet (hotels, airports), so this
 * only trusts an actual successful rate download.
 */
export async function syncPendingRates(): Promise<void> {
  const expenses = useExpensesStore()
  if (running || !expenses.hasPending || !navigator.onLine) return
  running = true
  try {
    const rates = useRatesStore()
    if (!(await rates.refresh()) || !rates.snapshot) return
    const count = await expenses.settlePendingRates(rates.snapshot)
    if (count) {
      useUiStore().toast(
        `Back online: ${count} offline expense${count === 1 ? '' : 's'} converted at the live online rate`,
        'info',
      )
    }
  } finally {
    running = false
  }
}

/** Retry when the connection comes back and every few minutes while anything is waiting. */
export function startPendingRateSync(): void {
  if (started) return
  started = true
  window.addEventListener('online', () => void syncPendingRates())
  setInterval(() => void syncPendingRates(), RETRY_MS)
  void syncPendingRates()
}
