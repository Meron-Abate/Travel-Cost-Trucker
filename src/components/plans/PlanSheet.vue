<script setup lang="ts">
import { computed, ref } from 'vue'
import type { PlanInput } from '@/types'
import { usePlansStore } from '@/stores/plans'
import { useTripsStore } from '@/stores/trips'
import { useUiStore } from '@/stores/ui'
import AppModal from '@/components/ui/AppModal.vue'
import PlanForm from './PlanForm.vue'

const ui = useUiStore()
const plans = usePlansStore()
const trips = useTripsStore()
const busy = ref(false)

const sheet = computed(() => ui.planSheet)
const existing = computed(() => (sheet.value.editingId ? plans.byId(sheet.value.editingId) : null))
const trip = computed(() => (existing.value ? trips.trips.find((t) => t.id === existing.value!.tripId) : trips.currentTrip) ?? null)

async function submit(input: PlanInput) {
  busy.value = true
  try {
    if (existing.value) await plans.updatePlan(existing.value.id, input)
    else await plans.addPlan(input)
    ui.toast(existing.value ? 'Plan updated' : `Added “${input.title.trim()}”`)
    ui.closePlanEditor()
  } catch (err) {
    ui.toast(err instanceof Error ? err.message : 'Could not save.', 'error')
  } finally {
    busy.value = false
  }
}

async function remove() {
  const p = existing.value
  if (!p) return
  const ok = await ui.confirm({ title: 'Delete this item?', message: `“${p.title}” will be removed from your plans.`, confirmLabel: 'Delete', danger: true })
  if (!ok) return
  await plans.deletePlan(p.id)
  ui.closePlanEditor()
  ui.toast('Removed from plans')
}
</script>

<template>
  <AppModal :open="sheet.open && !!trip" :title="existing ? 'Edit plan' : 'New plan'" @close="ui.closePlanEditor()">
    <PlanForm
      v-if="trip && sheet.open"
      :key="sheet.key"
      :trip="trip"
      :existing="existing"
      :busy="busy"
      @submit="submit"
      @cancel="ui.closePlanEditor()"
      @delete="remove"
    />
  </AppModal>
</template>
