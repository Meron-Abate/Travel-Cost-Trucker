<script setup lang="ts">
import { computed, onMounted, ref } from 'vue'
import { useRatesStore } from '@/stores/rates'
import { useExpensesStore } from '@/stores/expenses'
import { useOnline } from '@/composables/useOnline'
import { formatRelative } from '@/services/dates'
import { isScannerReadyOffline, prepareScannerForOffline } from '@/services/receiptScanner'
import AppIcon from '@/components/ui/AppIcon.vue'

const rates = useRatesStore()
const expenses = useExpensesStore()
const online = useOnline()

const appCached = ref(false)
const scannerReady = ref<boolean | null>(null)
const preparing = ref(false)
const scannerError = ref<string | null>(null)
const pendingCount = computed(() => expenses.expenses.filter((e) => e.ratePending).length)

async function check() {
  appCached.value = 'serviceWorker' in navigator && !!navigator.serviceWorker.controller
  scannerReady.value = await isScannerReadyOffline().catch(() => false)
}

async function prepare() {
  preparing.value = true
  scannerError.value = null
  try {
    await prepareScannerForOffline()
    await check()
    if (!scannerReady.value && !appCached.value) {
      scannerError.value = 'Downloaded. Offline storage turns on after the app is reloaded or installed.'
    }
  } catch {
    scannerError.value = 'Download failed. Check your connection and try again.'
  } finally {
    preparing.value = false
  }
}

onMounted(check)
</script>

<template>
  <ul class="divide-y divide-line text-sm">
    <li class="flex items-start gap-3 py-3 first:pt-0">
      <AppIcon :name="appCached ? 'check' : 'alert'" :size="18" class="mt-0.5 shrink-0" :class="appCached ? 'text-lime' : 'text-warn'" />
      <div class="min-w-0 flex-1">
        <p class="font-medium">App works without internet</p>
        <p class="text-xs text-muted">
          {{ appCached ? 'Saved on this device. Add it to your home screen to open it like an app.' : 'Reload the page once while online to finish saving it to this device.' }}
        </p>
      </div>
    </li>
    <li class="flex items-start gap-3 py-3">
      <AppIcon
        :name="rates.snapshot ? 'check' : 'alert'"
        :size="18"
        class="mt-0.5 shrink-0"
        :class="rates.snapshot ? 'text-lime' : 'text-warn'"
      />
      <div class="min-w-0 flex-1">
        <p class="font-medium">Exchange rates for offline use</p>
        <p class="text-xs text-muted">
          {{
            rates.snapshot
              ? `Downloaded ${formatRelative(rates.snapshot.fetchedAt)}. Used as an estimate while offline.`
              : 'Not downloaded yet. Connect once so offline expenses get an estimate.'
          }}
        </p>
      </div>
    </li>
    <li class="flex items-start gap-3 py-3">
      <AppIcon
        :name="scannerReady ? 'check' : 'camera'"
        :size="18"
        class="mt-0.5 shrink-0"
        :class="scannerReady ? 'text-lime' : 'text-warn'"
      />
      <div class="min-w-0 flex-1">
        <p class="font-medium">Receipt scanner offline</p>
        <p class="text-xs text-muted">
          {{ scannerReady ? 'Ready. Receipts are read on this device with no internet.' : 'About 7 MB, downloaded once. Do this on Wi-Fi before you travel.' }}
        </p>
        <p v-if="scannerError" class="mt-1 text-xs text-warn">{{ scannerError }}</p>
        <button
          v-if="!scannerReady"
          type="button"
          class="btn btn-secondary btn-sm mt-2"
          :disabled="!online || preparing"
          @click="prepare"
        >
          <AppIcon name="download" :size="14" :class="{ 'animate-pulse': preparing }" />
          {{ preparing ? 'Downloading…' : online ? 'Download now' : 'Connect to download' }}
        </button>
      </div>
    </li>
    <li v-if="pendingCount" class="flex items-start gap-3 py-3">
      <AppIcon name="clock" :size="18" class="mt-0.5 shrink-0 text-warn" />
      <div class="min-w-0 flex-1">
        <p class="font-medium">{{ pendingCount }} expense{{ pendingCount === 1 ? '' : 's' }} waiting for the online rate</p>
        <p class="text-xs text-muted">Converted automatically the next time the app is online.</p>
      </div>
    </li>
  </ul>
</template>
