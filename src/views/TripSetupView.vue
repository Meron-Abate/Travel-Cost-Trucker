<script setup lang="ts">
import { computed, ref } from 'vue'
import { useRouter } from 'vue-router'
import type { TripInput } from '@/types'
import { useTripsStore } from '@/stores/trips'
import { useUiStore } from '@/stores/ui'
import BrandMark from '@/components/layout/BrandMark.vue'
import TripForm from '@/components/trips/TripForm.vue'

const trips = useTripsStore()
const ui = useUiStore()
const router = useRouter()
const busy = ref(false)
const isFirst = computed(() => trips.trips.length === 0)

async function create(input: TripInput) {
  busy.value = true
  try {
    await trips.createTrip(input)
    router.replace('/dashboard')
  } catch (err) {
    ui.toast(err instanceof Error ? err.message : 'Could not create the trip.', 'error')
  } finally {
    busy.value = false
  }
}

async function useSample() {
  await trips.loadSampleTrip()
  router.replace('/dashboard')
}
</script>

<template>
  <div class="flex min-h-dvh flex-col items-center px-4 py-8 sm:justify-center">
    <div class="w-full max-w-md">
      <BrandMark class="mb-8" />
      <div class="card p-5 sm:p-6">
        <h1 class="text-xl font-semibold tracking-tight">{{ isFirst ? 'Create your trip' : 'New trip' }}</h1>
        <p class="mt-1 mb-5 text-sm text-muted">Set a budget and the currency you want totals in.</p>
        <TripForm
          :submit-label="isFirst ? 'Create trip' : 'Create and switch'"
          :busy="busy"
          :cancellable="!isFirst"
          @submit="create"
          @cancel="router.push('/dashboard')"
        />
      </div>
      <p v-if="isFirst" class="mt-5 text-center text-sm text-muted">
        Just looking?
        <button type="button" class="font-medium text-electric hover:text-cloud" @click="useSample">Explore with sample data</button>
      </p>
    </div>
  </div>
</template>
