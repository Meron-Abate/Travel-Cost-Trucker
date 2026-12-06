<script setup lang="ts">
import { computed } from 'vue'
import type { Trip } from '@/types'
import { daysInclusive, formatDateRange, toDateKey, tripStatus } from '@/services/dates'
import { useUiStore } from '@/stores/ui'
import AppIcon from '@/components/ui/AppIcon.vue'

/** Boarding-pass style trip header: destination, dates, currency route and a day countdown. */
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
  <section
    class="relative overflow-hidden rounded-3xl text-white shadow-[0_18px_40px_-18px_rgb(11_143_216/0.65)]"
    style="background: linear-gradient(115deg, #0b8fd8 0%, #10a9c4 48%, #f2876b 100%)"
  >
    <!-- Sun + flight path decoration -->
    <div class="pointer-events-none absolute -top-16 -right-10 size-56 rounded-full bg-[#ffd27a]/35 blur-2xl" aria-hidden="true" />
    <svg class="pointer-events-none absolute -top-2 right-0 h-32 w-2/3 text-white/45" viewBox="0 0 400 120" fill="none" aria-hidden="true" preserveAspectRatio="none">
      <path d="M0 110 C 120 10, 260 10, 400 60" stroke="currentColor" stroke-width="2" stroke-dasharray="2 8" stroke-linecap="round" />
    </svg>

    <div class="relative flex flex-col sm:flex-row">
      <!-- Main part -->
      <div class="min-w-0 flex-1 p-5 sm:p-6">
        <div class="flex items-center gap-2">
          <span class="inline-flex h-5 items-center rounded-full bg-white/22 px-2 text-[11px] font-semibold capitalize backdrop-blur-sm">
            {{ status }}
          </span>
          <span v-if="trip.isSample" class="inline-flex h-5 items-center rounded-full border border-dashed border-white/60 px-2 text-[10px] font-semibold tracking-wide uppercase">
            Sample
          </span>
        </div>
        <p class="mt-3 flex items-center gap-1.5 text-xs font-semibold tracking-wide text-white/80 uppercase">
          <AppIcon name="map" :size="13" /> {{ trip.destination || 'Destination' }}
        </p>
        <h1 class="mt-1 truncate text-2xl font-bold tracking-tight drop-shadow-sm sm:text-3xl">{{ trip.name }}</h1>
        <div class="mt-4 flex flex-wrap items-end gap-x-8 gap-y-3">
          <div>
            <p class="text-[10px] font-semibold tracking-widest text-white/70 uppercase">Dates</p>
            <p class="mt-0.5 text-sm font-semibold">{{ formatDateRange(trip.startDate, trip.endDate) }}</p>
          </div>
          <div>
            <p class="text-[10px] font-semibold tracking-widest text-white/70 uppercase">Money route</p>
            <p class="mt-0.5 flex items-center gap-2 text-sm font-semibold">
              {{ trip.currency }}
              <AppIcon name="plane" :size="15" class="rotate-45" />
              {{ local }}
            </p>
          </div>
        </div>
      </div>

      <!-- Perforation -->
      <div class="relative mx-5 border-t-2 border-dashed border-white/45 sm:mx-0 sm:my-5 sm:border-t-0 sm:border-l-2" aria-hidden="true">
        <span class="absolute -top-3 -left-8 size-6 rounded-full bg-midnight sm:-top-8 sm:-left-3" />
        <span class="absolute -top-3 -right-8 size-6 rounded-full bg-midnight sm:top-auto sm:-bottom-8 sm:-left-3" />
      </div>

      <!-- Stub -->
      <div class="flex items-center justify-between gap-4 p-5 sm:w-60 sm:flex-col sm:items-stretch sm:justify-center sm:p-6">
        <div class="sm:text-center">
          <p class="num text-3xl font-bold tracking-tight drop-shadow-sm">{{ countdown.big }}</p>
          <p class="text-xs font-medium text-white/85">{{ countdown.small }}</p>
        </div>
        <div class="flex gap-2 sm:flex-col">
          <button type="button" class="btn btn-primary h-10 px-3" @click="ui.openNewExpense()">
            <AppIcon name="plus" :size="16" /> Expense
          </button>
          <RouterLink
            to="/convert"
            class="btn h-10 border border-white/40 bg-white/18 px-3 text-white backdrop-blur-sm hover:bg-white/28"
            aria-label="Convert currency"
          >
            <AppIcon name="convert" :size="16" /> <span class="hidden sm:inline">Convert</span>
          </RouterLink>
        </div>
      </div>
    </div>
  </section>
</template>
