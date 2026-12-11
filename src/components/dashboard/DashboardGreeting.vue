<script setup lang="ts">
import { computed } from 'vue'
import type { Trip } from '@/types'
import { useSettingsStore } from '@/stores/settings'
import { daysInclusive, toDateKey, tripStatus } from '@/services/dates'

/** "Good evening, Meron! 👋" with a line about the trip, and a little flight path. */
const props = defineProps<{ trip: Trip }>()
const settings = useSettingsStore()

const hello = computed(() => {
  const h = new Date().getHours()
  const part = h < 5 ? 'Good night' : h < 12 ? 'Good morning' : h < 18 ? 'Good afternoon' : 'Good evening'
  // First name only: "Meron Abate" → "Good evening, Meron!"
  const name = settings.settings.displayName.trim().split(/\s+/)[0] ?? ''
  return name ? `${part}, ${name}!` : `${part}!`
})

const line = computed(() => {
  const place = props.trip.destination || props.trip.name
  const status = tripStatus(props.trip)
  if (status === 'upcoming') {
    const n = daysInclusive(toDateKey(), props.trip.startDate) - 1
    return n === 1 ? `Tomorrow you fly to ${place}. Let's get ready.` : `${n} days until ${place}. Let's plan your next adventure.`
  }
  if (status === 'active') return `Enjoy ${place}. Let's keep your budget on track.`
  return "Let's plan your next adventure."
})
</script>

<template>
  <div class="relative isolate flex items-center justify-between gap-4">
    <!-- The curve of the Earth from orbit, behind the flight path (night only) -->
    <img
      src="/images/earth-horizon.webp"
      alt=""
      aria-hidden="true"
      decoding="async"
      class="night-only pointer-events-none absolute -top-6 right-0 -z-10 hidden h-28 w-[26rem] object-cover object-[50%_42%] opacity-80 [mask-image:radial-gradient(ellipse_at_center,black_35%,transparent_72%)] sm:block"
    />
    <div class="min-w-0">
      <h1 class="truncate text-xl font-semibold tracking-tight sm:text-2xl">
        {{ hello }} <span aria-hidden="true">👋</span>
      </h1>
      <p class="mt-0.5 truncate text-sm text-muted">{{ line }}</p>
    </div>
    <!-- Flight path -->
    <svg class="pointer-events-none hidden h-14 w-56 shrink-0 text-electric sm:block" viewBox="0 0 220 56" fill="none" aria-hidden="true">
      <path d="M4 50 C 60 46, 120 34, 176 14" stroke="currentColor" stroke-opacity="0.45" stroke-width="1.5" stroke-dasharray="2 6" stroke-linecap="round" />
      <circle cx="4" cy="50" r="2.5" fill="currentColor" fill-opacity="0.6" />
      <g transform="translate(182 10) rotate(-22)">
        <path d="M-8 0 L10 -1 C13 -1 14 1 10 1.4 L-8 1.6Z M0 -1 L-6 -9 L-3 -9 L5 -1Z M0 1.5 L-6 9 L-3 9 L5 1.5Z M-7 0 L-10 -5 L-8 -5 L-4 0Z" fill="currentColor" />
      </g>
    </svg>
  </div>
</template>
