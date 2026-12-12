<script setup lang="ts">
import { computed, ref, watch } from 'vue'
import { useRouter } from 'vue-router'
import type { CurrencyCode, RateChoice, Trip } from '@/types'
import { CURRENCY_CODES } from '@/constants/currencies'
import { useTripsStore } from '@/stores/trips'
import { useExpensesStore } from '@/stores/expenses'
import { useRatesStore } from '@/stores/rates'
import { useSettingsStore, defaultSettings } from '@/stores/settings'
import { useUiStore } from '@/stores/ui'
import { usePlansStore } from '@/stores/plans'
import { useOnline } from '@/composables/useOnline'
import { clearAllData } from '@/db/repositories'
import { RATE_PROVIDER } from '@/services/rateProvider'
import { formatDateRange, formatRelative, formatTimestamp, tripStatus } from '@/services/dates'
import { formatMoney } from '@/services/money'
import AppIcon from '@/components/ui/AppIcon.vue'
import RateBadge from '@/components/ui/RateBadge.vue'
import SampleBadge from '@/components/ui/SampleBadge.vue'
import SegmentedControl from '@/components/ui/SegmentedControl.vue'
import StatusPill from '@/components/ui/StatusPill.vue'
import SettingsSection from '@/components/settings/SettingsSection.vue'
import CustomRatesManager from '@/components/settings/CustomRatesManager.vue'
import OfflineReadiness from '@/components/settings/OfflineReadiness.vue'
import BackupRestore from '@/components/settings/BackupRestore.vue'
import { useTour } from '@/composables/useTour'

const router = useRouter()
const trips = useTripsStore()
const expenses = useExpensesStore()
const rates = useRatesStore()
const settings = useSettingsStore()
const ui = useUiStore()
const online = useOnline()

const preferred = computed({
  get: () => settings.settings.preferredRateSource,
  set: (v: RateChoice) => void settings.update({ preferredRateSource: v }),
})

const coach = computed({
  get: () => (settings.settings.coach === false ? 'off' : 'on'),
  set: (v: 'on' | 'off') => void settings.update({ coach: v === 'on' }),
})

const theme = computed({
  get: () => settings.settings.appearance ?? 'night',
  set: (v: 'bright' | 'night') => void settings.update({ appearance: v }),
})

const nameDraft = ref(settings.settings.displayName)
watch(
  () => settings.settings.displayName,
  (v) => (nameDraft.value = v),
)
function saveName() {
  const v = nameDraft.value.trim().slice(0, 40)
  if (v !== settings.settings.displayName) void settings.update({ displayName: v })
}

function tripStats(t: Trip) {
  const list = expenses.forTrip(t.id)
  return `${list.length} expense${list.length === 1 ? '' : 's'} · budget ${formatMoney(t.budget, t.currency)}`
}

async function switchTo(t: Trip) {
  await trips.selectTrip(t.id)
  ui.toast(`Switched to ${t.name}`, 'info')
  router.push('/dashboard')
}

async function deleteTrip(t: Trip) {
  const count = expenses.forTrip(t.id).length
  const ok = await ui.confirm({
    title: `Delete "${t.name}"?`,
    message: `The trip and its ${count} expense${count === 1 ? '' : 's'} will be permanently deleted from this device.`,
    confirmLabel: 'Delete trip',
    danger: true,
  })
  if (!ok) return
  await trips.deleteTrip(t.id)
  ui.toast('Trip deleted')
  if (!trips.trips.length) router.replace('/setup')
}

async function toggleEquivalent(code: CurrencyCode) {
  const list = settings.settings.equivalentCurrencies
  const next = list.includes(code) ? list.filter((c) => c !== code) : [...list, code]
  await settings.update({ equivalentCurrencies: CURRENCY_CODES.filter((c) => next.includes(c)) })
}

async function removeFavorite(from: CurrencyCode, to: CurrencyCode) {
  await settings.toggleFavorite({ from, to })
}

async function loadSample() {
  await trips.loadSampleTrip()
  ui.toast('Sample trip loaded and selected', 'info')
  router.push('/dashboard')
}

const tour = useTour()
const toursOn = computed({
  get: () => (tour.enabled.value ? 'on' : 'off'),
  set: (v: string) => void tour.setEnabled(v === 'on'),
})
async function replayTours() {
  await tour.replayAll()
  ui.toast('Tours are back on. Each page shows its tour the next time you open it.')
  tour.startForRoute('settings')
}

async function removeSample() {
  const ok = await ui.confirm({
    title: 'Remove sample data?',
    message: 'The sample trip and every sample expense will be deleted. Your own records are not affected.',
    confirmLabel: 'Remove sample data',
    danger: true,
  })
  if (!ok) return
  await trips.removeSampleData()
  ui.toast('Sample data removed')
  if (!trips.trips.length) router.replace('/setup')
}

async function deleteEverything() {
  const ok = await ui.confirm({
    title: 'Delete all data?',
    message: 'All trips, expenses, custom rates, saved online rates and preferences will be erased from this device. This cannot be undone.',
    confirmLabel: 'Delete everything',
    danger: true,
  })
  if (!ok) return
  await clearAllData()
  trips.trips = []
  expenses.expenses = []
  usePlansStore().plans = []
  rates.customRates = []
  rates.snapshot = null
  settings.settings = defaultSettings()
  router.replace('/setup')
}
</script>

<template>
  <div class="space-y-5">
    <h1 class="text-2xl font-semibold tracking-tight">Settings</h1>

    <SettingsSection title="Your name" description="Used only for the greeting on Home, e.g. “Good evening, Meron!”. Stays on this device.">
      <input
        v-model="nameDraft"
        class="input max-w-xs"
        placeholder="First name"
        autocomplete="given-name"
        maxlength="40"
        aria-label="Your name"
        @change="saveName"
        @blur="saveName"
      />
    </SettingsSection>

    <SettingsSection title="Appearance" description="Night is the default dark look. Bright is a sunny, light look. You can also switch with the sun/moon button at the top.">
      <template #action>
        <SegmentedControl
          v-model="theme"
          label="Appearance"
          :options="[
            { value: 'night', label: 'Night' },
            { value: 'bright', label: 'Bright' },
          ]"
        />
      </template>
    </SettingsSection>

    <SettingsSection
      id="tours"
      data-tour="set-tours"
      title="Guided tours"
      description="A short tour of each page the first time you open it. You can also tap ? at the top to replay the tour of the page you are on."
    >
      <div class="flex flex-wrap items-center gap-3">
        <SegmentedControl
          v-model="toursOn"
          label="Guided tours"
          :options="[
            { value: 'on', label: 'On' },
            { value: 'off', label: 'Off' },
          ]"
        />
        <button type="button" class="btn btn-secondary btn-sm" @click="replayTours"><AppIcon name="refresh" :size="14" /> Replay all tours</button>
      </div>
    </SettingsSection>

    <SettingsSection
      id="backup"
      data-tour="set-backup"
      title="Backup"
      description="Your data lives only on this device. Keep a backup file so a lost phone or cleared browser does not take your trips with it."
    >
      <BackupRestore />
    </SettingsSection>

    <SettingsSection
      id="offline"
      data-tour="set-offline"
      title="Offline"
      description="Abroad without a SIM? Check these before you go. Expenses, receipts and conversions keep working with no internet."
    >
      <OfflineReadiness />
    </SettingsSection>

    <SettingsSection
      id="coach"
      title="Budget coach"
      description="Tips on the dashboard and a warning right after an expense that puts you over your daily limit or budget. Worked out on your phone from your own expenses, plans and budget, so it is free, private and works offline."
    >
      <SegmentedControl
        v-model="coach"
        label="Budget coach"
        :options="[
          { value: 'on', label: 'On' },
          { value: 'off', label: 'Off' },
        ]"
      />
    </SettingsSection>

    <SettingsSection id="trips" data-tour="set-trips" title="Trips" description="Each trip keeps its own budget and expenses. The selected trip drives the dashboard, expenses and reports.">
      <template #action>
        <RouterLink to="/setup?new=1" class="btn btn-primary btn-sm"><AppIcon name="plus" :size="15" /> New trip</RouterLink>
      </template>
      <ul class="divide-y divide-line">
        <li v-for="t in trips.sortedTrips" :key="t.id" class="flex flex-wrap items-center gap-3 py-3">
          <div class="min-w-0 flex-1">
            <p class="flex flex-wrap items-center gap-2 text-sm font-medium">
              {{ t.name }}
              <StatusPill :status="tripStatus(t)" />
              <SampleBadge v-if="t.isSample" />
              <span v-if="t.id === trips.currentTrip?.id" class="text-xs font-normal text-lime">Selected</span>
            </p>
            <p class="num mt-0.5 text-xs text-muted">
              <template v-if="t.destination">{{ t.destination }} · </template>{{ formatDateRange(t.startDate, t.endDate) }} · {{ tripStats(t) }}
            </p>
          </div>
          <div class="flex gap-1">
            <button v-if="t.id !== trips.currentTrip?.id" type="button" class="btn btn-secondary btn-sm" @click="switchTo(t)">Switch</button>
            <button type="button" class="icon-btn" :aria-label="`Edit ${t.name}`" @click="ui.openTripEditor(t.id)">
              <AppIcon name="edit" :size="15" />
            </button>
            <button type="button" class="icon-btn hover:!text-danger" :aria-label="`Delete ${t.name}`" @click="deleteTrip(t)">
              <AppIcon name="trash" :size="15" />
            </button>
          </div>
        </li>
      </ul>
    </SettingsSection>

    <SettingsSection
      title="Exchange rates"
      description="Online and custom rates are kept separately. Refreshing online rates never changes your custom rates or any recorded expense."
    >
      <div class="space-y-5">
        <div class="flex flex-wrap items-center justify-between gap-3">
          <div>
            <p class="text-sm font-medium">Default rate for new expenses</p>
            <p class="text-xs text-muted">You can still switch per conversion or expense.</p>
          </div>
          <SegmentedControl
            v-model="preferred"
            label="Default rate source"
            :options="[
              { value: 'online', label: 'Online' },
              { value: 'custom', label: 'Custom' },
            ]"
          />
        </div>

        <div class="rounded-xl border border-line p-4">
          <div class="flex flex-wrap items-center justify-between gap-3">
            <div>
              <p class="flex items-center gap-2 text-sm font-medium">Online rates <RateBadge :kind="rates.onlineStatus" /></p>
              <p class="mt-0.5 text-xs text-muted">
                <template v-if="rates.snapshot">
                  {{ RATE_PROVIDER.name }} · published {{ formatTimestamp(rates.snapshot.providerUpdatedAt) }} · downloaded
                  {{ formatRelative(rates.snapshot.fetchedAt) }}
                </template>
                <template v-else>Not downloaded yet.</template>
              </p>
              <p v-if="rates.lastError" class="mt-1 text-xs text-danger">{{ rates.lastError }}</p>
            </div>
            <button type="button" class="btn btn-secondary btn-sm" :disabled="!online || rates.refreshing" @click="rates.refresh()">
              <AppIcon name="refresh" :size="14" :class="{ 'animate-spin': rates.refreshing }" /> Refresh now
            </button>
          </div>
        </div>

        <div>
          <p class="mb-1 text-sm font-medium">Custom rates</p>
          <CustomRatesManager />
        </div>
      </div>
    </SettingsSection>

    <div class="grid gap-5 lg:grid-cols-2">
      <SettingsSection title="Saved currency pairs" description="Shortcuts shown at the top of the converter. Add pairs from the converter with “Save pair”.">
        <div v-if="settings.settings.favoritePairs.length" class="flex flex-wrap gap-2">
          <span v-for="p in settings.settings.favoritePairs" :key="`${p.from}-${p.to}`" class="chip pr-1">
            {{ p.from }} → {{ p.to }}
            <button type="button" class="icon-btn size-6" :aria-label="`Remove ${p.from} to ${p.to}`" @click="removeFavorite(p.from, p.to)">
              <AppIcon name="close" :size="13" />
            </button>
          </span>
        </div>
        <p v-else class="text-sm text-muted">No saved pairs.</p>
      </SettingsSection>

      <SettingsSection title="Dashboard equivalents" description="Currencies shown next to your trip totals, at current rates.">
        <div class="flex flex-wrap gap-2">
          <button
            v-for="c in CURRENCY_CODES"
            :key="c"
            type="button"
            class="chip"
            :class="{ 'chip-active': settings.settings.equivalentCurrencies.includes(c) }"
            :aria-pressed="settings.settings.equivalentCurrencies.includes(c)"
            @click="toggleEquivalent(c)"
          >
            <AppIcon v-if="settings.settings.equivalentCurrencies.includes(c)" name="check" :size="13" class="text-lime" />
            {{ c }}
          </button>
        </div>
      </SettingsSection>
    </div>

    <SettingsSection
      title="Sample data"
      description="A preview trip to explore the app. Sample records are marked “Sample” everywhere and are never mixed into your own trips."
    >
      <div class="flex flex-wrap gap-2">
        <button type="button" class="btn btn-secondary" @click="loadSample">Load sample Dubai trip</button>
        <button v-if="trips.hasSampleData || expenses.expenses.some((e) => e.isSample)" type="button" class="btn btn-danger" @click="removeSample">
          Remove sample data
        </button>
      </div>
    </SettingsSection>

    <SettingsSection
      title="Data & storage"
      description="Everything is stored privately on this device (IndexedDB) and works offline. Cloud sync is not enabled."
    >
      <button type="button" class="btn btn-danger" @click="deleteEverything">
        <AppIcon name="trash" :size="16" /> Delete all data
      </button>
    </SettingsSection>
  </div>
</template>
