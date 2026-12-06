import { defineStore } from 'pinia'
import { computed, ref } from 'vue'
import { customRateRepo, snapshotRepo } from '@/db/repositories'
import { fetchOnlineRates } from '@/services/rateProvider'
import {
  findCustomRate,
  onlineCrossRate,
  pairKey,
  resolveRate,
  resolveTripRate,
  type ResolvedRate,
} from '@/services/conversion'
import { normalizeRate } from '@/services/money'
import type { CurrencyCode, CustomRate, OnlineRateSnapshot, RateChoice } from '@/types'
import { useSettingsStore } from './settings'

/** live = downloaded during this session; cached = loaded from device storage. */
export type OnlineRateStatus = 'live' | 'cached' | 'outdated' | 'unavailable'

const OUTDATED_AFTER_MS = 24 * 60 * 60 * 1000
const AUTO_REFRESH_AFTER_MS = 6 * 60 * 60 * 1000

export const useRatesStore = defineStore('rates', () => {
  const snapshot = ref<OnlineRateSnapshot | null>(null)
  const customRates = ref<CustomRate[]>([])
  const fetchedThisSession = ref(false)
  const refreshing = ref(false)
  const lastError = ref<string | null>(null)
  const now = ref(Date.now())
  setInterval(() => (now.value = Date.now()), 60_000)

  const snapshotAge = computed(() => (snapshot.value ? now.value - new Date(snapshot.value.fetchedAt).getTime() : Infinity))

  const onlineStatus = computed<OnlineRateStatus>(() => {
    if (!snapshot.value) return 'unavailable'
    if (snapshotAge.value > OUTDATED_AFTER_MS) return 'outdated'
    return fetchedThisSession.value ? 'live' : 'cached'
  })

  const sortedCustomRates = computed(() =>
    [...customRates.value].sort((a, b) => a.from.localeCompare(b.from) || a.to.localeCompare(b.to)),
  )

  async function load() {
    const [snap, custom] = await Promise.all([snapshotRepo.latest(), customRateRepo.all()])
    snapshot.value = snap ?? null
    customRates.value = custom
  }

  async function refresh(): Promise<boolean> {
    if (refreshing.value) return false
    refreshing.value = true
    lastError.value = null
    try {
      const fresh = await fetchOnlineRates()
      await snapshotRepo.save(fresh)
      snapshot.value = fresh
      fetchedThisSession.value = true
      now.value = Date.now()
      return true
    } catch (err) {
      lastError.value = navigator.onLine
        ? err instanceof Error
          ? err.message
          : 'Could not refresh rates.'
        : 'You are offline. Saved rates are still available.'
      return false
    } finally {
      refreshing.value = false
    }
  }

  /** Silent background refresh on start-up when online and rates are old. */
  async function refreshIfStale() {
    if (navigator.onLine && snapshotAge.value > AUTO_REFRESH_AFTER_MS) await refresh()
  }

  function getRate(from: CurrencyCode, to: CurrencyCode, choice: RateChoice): ResolvedRate | null {
    return resolveRate(choice, from, to, snapshot.value, customRates.value)
  }

  /** Preferred source first, falling back to the other one (used for display-only equivalents). */
  function bestRate(from: CurrencyCode, to: CurrencyCode): ResolvedRate | null {
    const preferred = useSettingsStore().settings.preferredRateSource
    return getRate(from, to, preferred) ?? getRate(from, to, preferred === 'online' ? 'custom' : 'online')
  }

  function tripRate(home: CurrencyCode, local: CurrencyCode): ResolvedRate | null {
    return resolveTripRate(home, local, snapshot.value, customRates.value)
  }

  /**
   * Save the traveller's actual exchange rate, entered as "1 local = x home" (how
   * exchange offices quote it). A conflicting reverse-direction record is removed so
   * the new rate is the one that applies.
   */
  async function saveTripRate(home: CurrencyCode, local: CurrencyCode, homePerLocal: number) {
    const reverse = customRates.value.find((r) => r.from === home && r.to === local)
    if (reverse) await deleteCustomRate(reverse.id)
    return saveCustomRate(local, home, homePerLocal)
  }

  function onlineRate(from: string, to: string) {
    return onlineCrossRate(snapshot.value, from, to)
  }

  function customRate(from: string, to: string) {
    return findCustomRate(customRates.value, from, to)
  }

  async function saveCustomRate(from: CurrencyCode, to: CurrencyCode, rate: number): Promise<CustomRate> {
    if (from === to) throw new Error('Choose two different currencies.')
    if (!Number.isFinite(rate) || rate <= 0) throw new Error('Enter a rate greater than zero.')
    const id = pairKey(from, to)
    const now = new Date().toISOString()
    const existing = customRates.value.find((r) => r.id === id)
    const record: CustomRate = { id, from, to, rate: normalizeRate(rate), createdAt: existing?.createdAt ?? now, updatedAt: now }
    await customRateRepo.put(record)
    customRates.value = existing ? customRates.value.map((r) => (r.id === id ? record : r)) : [...customRates.value, record]
    return record
  }

  async function deleteCustomRate(id: string) {
    await customRateRepo.remove(id)
    customRates.value = customRates.value.filter((r) => r.id !== id)
  }

  return {
    snapshot,
    customRates,
    sortedCustomRates,
    fetchedThisSession,
    refreshing,
    lastError,
    onlineStatus,
    load,
    refresh,
    refreshIfStale,
    getRate,
    bestRate,
    tripRate,
    saveTripRate,
    onlineRate,
    customRate,
    saveCustomRate,
    deleteCustomRate,
  }
})
