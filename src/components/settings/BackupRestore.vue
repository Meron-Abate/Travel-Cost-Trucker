<script setup lang="ts">
import { computed, ref } from 'vue'
import { useExpensesStore } from '@/stores/expenses'
import { useBackup } from '@/composables/useBackup'
import { formatRelative } from '@/services/dates'
import AppIcon from '@/components/ui/AppIcon.vue'

/** Settings → Backup: save everything to a file, restore it on this or another device. */
const expenses = useExpensesStore()
const { busy, last, backUp, restore } = useBackup()
const includeReceipts = ref(true)

const receiptCount = computed(() => expenses.expenses.filter((e) => e.hasReceipt).length)
const ownExpenses = computed(() => expenses.expenses.filter((e) => !e.isSample).length)
/** Nudge when there is real data and no backup in the last week. */
const due = computed(() => ownExpenses.value > 0 && (!last.value || Date.now() - new Date(last.value).getTime() > 7 * 86_400_000))
</script>

<template>
  <div class="space-y-4">
    <div
      class="flex items-start gap-3 rounded-xl border p-3"
      :class="due ? 'border-warn/40 bg-warn/10' : 'border-line bg-midnight/40'"
      role="status"
    >
      <AppIcon :name="due ? 'alert' : last ? 'check' : 'download'" :size="18" class="mt-0.5 shrink-0" :class="due ? 'text-warn' : last ? 'text-accent' : 'text-muted'" />
      <div class="text-sm">
        <p class="font-medium">
          <template v-if="last">Last backup {{ formatRelative(last) }}</template>
          <template v-else>Not backed up yet</template>
        </p>
        <p class="mt-0.5 text-xs text-muted">
          <template v-if="due">
            Your {{ ownExpenses }} expense{{ ownExpenses === 1 ? ' is' : 's are' }} only on this phone. Save a backup in case it is lost or the browser data is cleared.
          </template>
          <template v-else-if="last">Back up again after a few days of spending.</template>
          <template v-else>Once you add your own expenses, save a backup now and then.</template>
        </p>
      </div>
    </div>

    <label v-if="receiptCount" class="flex cursor-pointer items-center justify-between gap-3 text-sm">
      <span>
        Include receipt photos ({{ receiptCount }})
        <span class="block text-xs text-muted">Makes the file bigger.</span>
      </span>
      <input v-model="includeReceipts" type="checkbox" role="switch" class="switch" />
    </label>

    <div class="flex flex-wrap gap-2">
      <button type="button" class="btn btn-primary" :disabled="!!busy" @click="backUp(includeReceipts && receiptCount > 0)">
        <AppIcon name="download" :size="16" />
        {{ busy === 'backup' ? 'Preparing…' : 'Back up now' }}
      </button>
      <button type="button" class="btn btn-secondary" :disabled="!!busy" @click="restore()">
        <AppIcon name="refresh" :size="16" />
        {{ busy === 'restore' ? 'Restoring…' : 'Restore from a file' }}
      </button>
    </div>
    <p class="text-xs text-muted">
      The backup is one file with your trips, expenses, plans, custom rates and preferences. Save it to Files, iCloud Drive or send it to
      yourself. It never leaves your phone unless you share it.
    </p>
    <p class="flex items-start gap-2 rounded-lg bg-electric/10 px-3 py-2 text-xs text-muted">
      <AppIcon name="lightbulb" :size="14" class="mt-px shrink-0 text-electric" />
      <span>
        This file is for restoring into Travel Ledger, not for reading. To see or share your spending, use
        <RouterLink to="/reports" class="font-medium text-electric">Reports</RouterLink> → <b class="font-medium text-cloud">PDF report</b> or
        <b class="font-medium text-cloud">Export CSV</b>.
      </span>
    </p>
  </div>
</template>
