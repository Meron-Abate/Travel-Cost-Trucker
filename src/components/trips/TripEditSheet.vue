<script setup lang="ts">
import { computed, ref } from 'vue'
import { useTripsStore } from '@/stores/trips'
import { useExpensesStore } from '@/stores/expenses'
import { useUiStore } from '@/stores/ui'
import type { TripInput } from '@/types'
import AppModal from '@/components/ui/AppModal.vue'
import TripForm from './TripForm.vue'

const ui = useUiStore()
const trips = useTripsStore()
const expenses = useExpensesStore()
const busy = ref(false)

const trip = computed(() => trips.trips.find((t) => t.id === ui.tripSheet.tripId) ?? null)
const locked = computed(() => (trip.value ? expenses.forTrip(trip.value.id).length > 0 : false))

async function save(input: TripInput) {
  if (!trip.value) return
  busy.value = true
  try {
    await trips.updateTrip(trip.value.id, input)
    ui.toast('Trip updated')
    ui.closeTripEditor()
  } catch (err) {
    ui.toast(err instanceof Error ? err.message : 'Could not save the trip.', 'error')
  } finally {
    busy.value = false
  }
}
</script>

<template>
  <AppModal :open="ui.tripSheet.open && !!trip" title="Edit trip" @close="ui.closeTripEditor()">
    <TripForm
      v-if="trip"
      :key="trip.id"
      :initial="trip"
      submit-label="Save changes"
      :currency-locked="locked"
      :busy="busy"
      cancellable
      @submit="save"
      @cancel="ui.closeTripEditor()"
    />
  </AppModal>
</template>
