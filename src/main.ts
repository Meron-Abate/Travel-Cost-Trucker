import '@fontsource-variable/inter'
import './style.css'
import { createApp } from 'vue'
import { createPinia } from 'pinia'
import { registerSW } from 'virtual:pwa-register'
import App from './App.vue'
import { router } from './router'
import { useSettingsStore } from './stores/settings'
import { useTripsStore } from './stores/trips'
import { useExpensesStore } from './stores/expenses'
import { useRatesStore } from './stores/rates'
import { usePlansStore } from './stores/plans'
import { applyThemeFromSettings } from './composables/useTheme'
import { startPendingRateSync } from './services/pendingRateSync'
import { autoPrepareScanner } from './services/receiptScanner'

async function start() {
  const app = createApp(App)
  app.use(createPinia())

  // Load persisted state before routing, so returning users land straight on their
  // dashboard and nobody sees a flash of the trip-creation screen.
  const settings = useSettingsStore()
  await settings.load()
  applyThemeFromSettings()
  const rates = useRatesStore()
  await Promise.all([useExpensesStore().load(), usePlansStore().load(), rates.load()])
  await useTripsStore().load()

  app.use(router)
  await router.isReady()
  app.mount('#app')

  // Refresh first, then convert anything saved offline (they share the one rate download).
  void rates.refreshIfStale().then(startPendingRateSync)
  registerSW({
    immediate: true,
    // Phones keep the app open (or frozen in the background) for days and rarely look for a new
    // version. Check whenever the app comes back to the screen, and hourly while it is open;
    // a new version then installs and the page reloads into it.
    onRegisteredSW(_url, registration) {
      if (!registration) return
      const check = () => {
        if (document.visibilityState === 'visible' && navigator.onLine) void registration.update().catch(() => {})
      }
      document.addEventListener('visibilitychange', check)
      setInterval(check, 60 * 60 * 1000)
    },
  })
  // Download the receipt scanner in the background, so it already works on the trip without internet.
  setTimeout(() => void autoPrepareScanner(), 15_000)
}

start().catch((err) => {
  console.error(err)
  const root = document.getElementById('app')
  if (root) {
    root.innerHTML =
      '<p style="padding:2rem;font-family:system-ui;color:#E8EDF3">Travel Ledger could not open its local database. ' +
      'Private browsing modes can block storage — please open the app in a normal window.</p>'
  }
})
