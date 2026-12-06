<script setup lang="ts">
import { useTripsStore } from '@/stores/trips'
import { useUiStore } from '@/stores/ui'
import AppIcon from '@/components/ui/AppIcon.vue'

const trips = useTripsStore()
const ui = useUiStore()

async function remove() {
  const ok = await ui.confirm({
    title: 'Remove sample data?',
    message: 'The sample trip and every sample expense will be deleted. Your own trips and expenses are not affected.',
    confirmLabel: 'Remove sample data',
    danger: true,
  })
  if (!ok) return
  await trips.removeSampleData()
  ui.toast('Sample data removed')
}
</script>

<template>
  <div class="flex flex-col gap-3 rounded-2xl border border-dashed border-warn/40 bg-warn/5 px-4 py-3 text-sm sm:flex-row sm:items-center">
    <AppIcon name="alert" class="hidden text-warn sm:block" />
    <p class="flex-1 text-cloud/90">
      <span class="font-semibold text-warn">Sample data.</span>
      This trip contains preview records, not real expenses.
    </p>
    <button type="button" class="btn btn-secondary btn-sm" @click="remove">Remove sample data</button>
  </div>
</template>
