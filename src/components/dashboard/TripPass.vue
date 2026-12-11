<script setup lang="ts">
import { computed } from 'vue'
import type { Trip } from '@/types'
import { daysInclusive, formatDateRange, toDateKey, tripStatus } from '@/services/dates'
import { useUiStore } from '@/stores/ui'
import AppIcon from '@/components/ui/AppIcon.vue'
import SunsetFlight from './SunsetFlight.vue'
import FlightPlane from './FlightPlane.vue'
import DayCity from './DayCity.vue'

/** Trip hero over a sunset flight: destination, dates, currency route, day counter and quick actions. */
const props = defineProps<{ trip: Trip; daysElapsed: number; daysTotal: number }>()
const ui = useUiStore()

const status = computed(() => tripStatus(props.trip))
const countdown = computed(() => {
  const today = toDateKey()
  if (status.value === 'upcoming') {
    const n = daysInclusive(today, props.trip.startDate) - 1
    return { big: String(n), small: n === 1 ? 'day to go' : 'days to go' }
  }
  if (status.value === 'completed') return { big: '✓', small: 'trip complete' }
  return { big: `${props.daysElapsed}/${props.daysTotal}`, small: 'day of trip' }
})
const local = computed(() => props.trip.localCurrency ?? props.trip.currency)
</script>

<template>
  <section class="relative isolate overflow-hidden rounded-3xl border border-white/10 text-white shadow-[0_24px_60px_-24px_rgb(0_0_0/0.9)]">
    <!-- Night: sunset flight. Day: a blue sky over the city. -->
    <SunsetFlight class="night-only absolute inset-0 -z-10 size-full" />
    <DayCity class="day-only absolute inset-0 -z-10 size-full" />
    <!-- The plane: centre-right on wide cards (clear of the day counter), lower right on phones -->
    <FlightPlane
      class="night-only pointer-events-none absolute -z-10 top-[24%] -right-[14%] w-[86%] sm:top-[16%] sm:right-[20%] sm:w-[46%] lg:right-[22%] lg:w-[40%]"
    />
    <!-- Darker on the left so the text stays readable over the sky -->
    <div class="night-only absolute inset-0 -z-10 bg-gradient-to-r from-[#07101f]/85 via-[#07101f]/35 to-transparent" aria-hidden="true" />
    <div class="day-only absolute inset-0 -z-10 bg-gradient-to-r from-[#164fae]/75 via-[#1f63d1]/25 to-transparent" aria-hidden="true" />

    <div class="flex min-h-56 flex-col p-5 sm:min-h-64 sm:p-7">
      <div class="flex items-start justify-between gap-3">
        <div class="flex items-center gap-2">
          <span
            class="inline-flex h-6 items-center rounded-full px-2.5 text-[11px] font-semibold capitalize"
            :class="status === 'active' ? 'bg-electric/90 text-white' : 'bg-white/20 backdrop-blur-sm'"
          >
            {{ status }}
          </span>
          <span v-if="trip.isSample" class="inline-flex h-6 items-center rounded-full border border-dashed border-white/60 px-2 text-[10px] font-semibold tracking-wide uppercase">
            Sample
          </span>
        </div>
        <!-- Day counter -->
        <div class="hero-glass rounded-2xl px-3.5 py-2 text-right backdrop-blur-md">
          <p class="num text-2xl leading-none font-bold tracking-tight">{{ countdown.big }}</p>
          <p class="mt-1 text-[11px] font-medium text-white/80">{{ countdown.small }}</p>
        </div>
      </div>

      <div class="mt-auto pt-6">
        <p class="flex items-center gap-1.5 text-xs font-semibold tracking-wide text-white/80 uppercase">
          <AppIcon name="map" :size="13" /> {{ trip.destination || 'Destination' }}
        </p>
        <h1 class="mt-1 line-clamp-2 text-3xl font-bold tracking-tight break-words drop-shadow sm:text-5xl">{{ trip.name }}</h1>
        <div class="mt-3 flex flex-wrap items-end justify-between gap-x-6 gap-y-4">
          <div class="flex flex-wrap items-center gap-x-5 gap-y-2 text-sm font-medium text-white/90">
            <span class="flex items-center gap-1.5">
              <AppIcon name="calendar" :size="15" /> {{ formatDateRange(trip.startDate, trip.endDate) }}
            </span>
            <span class="flex items-center gap-2">
              {{ trip.currency }}
              <AppIcon name="plane" :size="15" class="rotate-45" />
              {{ local }}
            </span>
          </div>
          <div class="flex gap-2">
            <button type="button" class="btn btn-primary h-10 px-4" @click="ui.openNewExpense()">
              <AppIcon name="plus" :size="16" /> Expense
            </button>
            <RouterLink to="/plans" class="hero-ghost btn h-10 px-3.5 backdrop-blur-md">
              <AppIcon name="calendar" :size="16" /> <span>Plans</span>
            </RouterLink>
            <RouterLink
              to="/convert"
              class="hero-ghost btn h-10 px-3 backdrop-blur-md"
              aria-label="Convert currency"
            >
              <AppIcon name="convert" :size="16" />
            </RouterLink>
          </div>
        </div>
      </div>
    </div>
  </section>
</template>
