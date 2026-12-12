import { createRouter, createWebHistory } from 'vue-router'
import { useTripsStore } from './stores/trips'
import DashboardView from './views/DashboardView.vue'
import ConverterView from './views/ConverterView.vue'
import PlansView from './views/PlansView.vue'
import ExpensesView from './views/ExpensesView.vue'
import ReportsView from './views/ReportsView.vue'
import SettingsView from './views/SettingsView.vue'
import TripSetupView from './views/TripSetupView.vue'
import ReportPrintView from './views/ReportPrintView.vue'

declare module 'vue-router' {
  interface RouteMeta {
    title?: string
    bare?: boolean
  }
}

export const router = createRouter({
  history: createWebHistory(),
  routes: [
    { path: '/', redirect: '/dashboard' },
    { path: '/setup', name: 'setup', component: TripSetupView, meta: { title: 'New trip', bare: true } },
    { path: '/dashboard', name: 'dashboard', component: DashboardView, meta: { title: 'Dashboard' } },
    { path: '/plans', name: 'plans', component: PlansView, meta: { title: 'Plans' } },
    { path: '/convert', name: 'convert', component: ConverterView, meta: { title: 'Currency Converter' } },
    { path: '/expenses', name: 'expenses', component: ExpensesView, meta: { title: 'Expenses' } },
    { path: '/reports', name: 'reports', component: ReportsView, meta: { title: 'Reports' } },
    { path: '/reports/print', name: 'report-print', component: ReportPrintView, meta: { title: 'Trip report', bare: true } },
    { path: '/settings', name: 'settings', component: SettingsView, meta: { title: 'Settings' } },
    { path: '/:pathMatch(.*)*', redirect: '/dashboard' },
  ],
  scrollBehavior: () => ({ top: 0 }),
})

router.beforeEach((to) => {
  const trips = useTripsStore()
  const hasTrip = trips.trips.length > 0
  // First visit: the only screen is trip creation.
  if (!hasTrip && to.name !== 'setup') return { name: 'setup' }
  // Returning users never see the setup screen unless they ask for another trip.
  if (hasTrip && to.name === 'setup' && to.query.new !== '1') return { name: 'dashboard' }
})

router.afterEach((to) => {
  document.title = to.meta.title ? `${to.meta.title} · Travel Ledger` : 'Travel Ledger'
})
