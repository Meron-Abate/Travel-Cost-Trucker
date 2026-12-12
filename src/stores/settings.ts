import { defineStore } from 'pinia'
import { computed, ref } from 'vue'
import { settingsRepo } from '@/db/repositories'
import { isCurrencyCode } from '@/constants/currencies'
import type { CurrencyPair, Settings } from '@/types'

export function defaultSettings(): Settings {
  return {
    id: 'app',
    currentTripId: null,
    preferredRateSource: 'online',
    equivalentCurrencies: ['USD', 'ETB'],
    dashboardCurrency: 'local',
    appearance: 'night',
    displayName: '',
    coach: true,
    favoritePairs: [
      { from: 'AED', to: 'ETB' },
      { from: 'USD', to: 'AED' },
    ],
    converter: { from: 'AED', to: 'ETB', amount: '100', source: 'online' },
    tours: { enabled: true, seen: [] },
  }
}

export const useSettingsStore = defineStore('settings', () => {
  const settings = ref<Settings>(defaultSettings())

  async function load() {
    const stored = await settingsRepo.get()
    if (stored) {
      const defaults = defaultSettings()
      // Older versions stored the dollar view as 'usd' and the look as `theme` (now replaced by
      // `appearance`, which starts in Night for everyone).
      const { theme: _legacyTheme, ...rest } = stored as Settings & { theme?: unknown }
      const dash = (rest.dashboardCurrency as string) === 'usd' ? 'USD' : rest.dashboardCurrency
      settings.value = {
        ...defaults,
        ...rest,
        dashboardCurrency: dash === 'home' || dash === 'local' || isCurrencyCode(dash) ? dash : defaults.dashboardCurrency,
        appearance: rest.appearance === 'bright' ? 'bright' : 'night',
        displayName: typeof rest.displayName === 'string' ? rest.displayName : '',
        converter: { ...defaults.converter, ...rest.converter },
        equivalentCurrencies: (rest.equivalentCurrencies ?? defaults.equivalentCurrencies).filter(isCurrencyCode),
        tours: {
          enabled: rest.tours?.enabled !== false,
          seen: Array.isArray(rest.tours?.seen) ? rest.tours.seen.filter((x): x is string => typeof x === 'string') : [],
        },
      }
    }
  }

  async function update(patch: Partial<Omit<Settings, 'id'>>) {
    settings.value = { ...settings.value, ...patch }
    await settingsRepo.save(settings.value)
  }

  const samePair = (a: CurrencyPair, b: CurrencyPair) => a.from === b.from && a.to === b.to

  function isFavorite(pair: CurrencyPair) {
    return settings.value.favoritePairs.some((p) => samePair(p, pair))
  }

  async function toggleFavorite(pair: CurrencyPair) {
    const list = settings.value.favoritePairs
    await update({
      favoritePairs: isFavorite(pair) ? list.filter((p) => !samePair(p, pair)) : [...list, { ...pair }],
    })
  }

  return {
    settings,
    currentTripId: computed(() => settings.value.currentTripId),
    load,
    update,
    isFavorite,
    toggleFavorite,
  }
})
