<script setup lang="ts">
import { computed, ref } from 'vue'
import { useRouter } from 'vue-router'
import type { TripInput } from '@/types'
import { useTripsStore } from '@/stores/trips'
import { useUiStore } from '@/stores/ui'
import { useSettingsStore } from '@/stores/settings'
import { toggleAppearance } from '@/composables/useTheme'
import BrandMark from '@/components/layout/BrandMark.vue'
import WorldMap from '@/components/layout/WorldMap.vue'
import TripForm from '@/components/trips/TripForm.vue'
import AppIcon from '@/components/ui/AppIcon.vue'
import { useBackup } from '@/composables/useBackup'

/** First screen (and "New trip"): an airliner over the Earth, a world map, and the trip form on glass. */
const trips = useTripsStore()
const ui = useUiStore()
const settings = useSettingsStore()
const router = useRouter()
const busy = ref(false)
const isFirst = computed(() => trips.trips.length === 0)
const isBright = computed(() => settings.settings.appearance === 'bright')
const backup = useBackup()

/** New phone: bring trips back from a backup file. */
async function restoreBackup() {
  if (await backup.restore()) router.replace('/dashboard')
}

const features = [
  { icon: 'receipt', label: 'Track expenses' },
  { icon: 'barChart', label: 'Manage budget' },
  { icon: 'wifiOff', label: 'Works offline' },
] as const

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
  <div class="relative isolate min-h-dvh overflow-hidden">
    <!-- Scenery -->
    <div class="pointer-events-none absolute inset-0 -z-10" aria-hidden="true">
      <img
        src="/images/cloud-flight.webp"
        alt=""
        decoding="async"
        class="setup-plane absolute top-0 left-0 hidden h-[52%] w-full object-cover object-[45%_15%] opacity-60 sm:block lg:h-[70%] lg:object-[30%_20%] lg:opacity-100 [mask-image:linear-gradient(to_bottom,black_45%,transparent),linear-gradient(to_right,black_40%,transparent)] [mask-composite:intersect] lg:w-[62%]"
      />
      <img
        src="/images/earth-horizon.webp"
        alt=""
        decoding="async"
        class="night-only absolute -bottom-10 -left-[10%] h-[46%] w-[85%] object-cover object-[50%_35%] opacity-90 [mask-image:radial-gradient(ellipse_at_40%_60%,black_40%,transparent_72%)] lg:w-[60%]"
      />
      <WorldMap class="absolute top-[20%] -right-[3%] hidden w-[46%] max-w-[48rem] lg:block" />
      <div class="setup-shade absolute inset-0" />
    </div>

    <header class="relative z-10 mx-auto flex max-w-7xl items-center justify-between px-4 pt-3 sm:px-8 sm:pt-5">
      <BrandMark />
      <button
        type="button"
        class="icon-btn glass size-10 rounded-full"
        :aria-label="isBright ? 'Switch to dark mode' : 'Switch to bright mode'"
        :title="isBright ? 'Dark mode' : 'Bright mode'"
        @click="toggleAppearance()"
      >
        <AppIcon :name="isBright ? 'moon' : 'sun'" :size="18" />
      </button>
    </header>

    <!-- Headline and form sit in the middle of the screen below the top bar, on every phone size -->
    <main
      class="relative z-10 mx-auto grid min-h-[calc(100dvh-3.5rem)] max-w-7xl content-center items-center gap-3 px-4 py-2 sm:min-h-[calc(100dvh-4.5rem)] sm:gap-8 sm:px-8 sm:py-8 lg:min-h-[calc(100dvh-5rem)] [@media(min-height:600px)]:gap-6 lg:grid-cols-[minmax(0,1fr)_minmax(0,30rem)_minmax(0,0.55fr)] lg:gap-10 lg:pt-0"
    >
      <!-- Headline -->
      <section class="max-w-md sm:pt-2 lg:pt-24">
        <h1 class="text-2xl leading-[1.1] font-bold tracking-tight sm:text-5xl sm:leading-[1.05] lg:text-6xl">
          Plan your next
          <span class="relative inline-block">
            <span class="setup-gradient">Adventure</span>
            <svg class="absolute -bottom-2 left-0 h-3 w-full" viewBox="0 0 200 12" preserveAspectRatio="none" aria-hidden="true">
              <path d="M2 9 C 50 2, 120 2, 198 7" stroke="url(#setup-swoosh)" stroke-width="3" fill="none" stroke-linecap="round" />
              <defs>
                <linearGradient id="setup-swoosh" x1="0" x2="1">
                  <stop offset="0" stop-color="var(--color-accent)" />
                  <stop offset="1" stop-color="var(--color-electric)" />
                </linearGradient>
              </defs>
            </svg>
          </span>
        </h1>
        <p class="mt-5 hidden max-w-xs text-sm text-muted sm:block sm:text-base">You travel. You enjoy the journey. We'll handle the numbers.</p>
        <ul class="mt-6 hidden gap-6 sm:flex">
          <li v-for="f in features" :key="f.label" class="flex flex-col items-center gap-1.5 text-center">
            <span class="glass flex size-10 items-center justify-center rounded-xl text-electric">
              <AppIcon :name="f.icon" :size="18" />
            </span>
            <span class="text-[11px] leading-tight text-muted">{{ f.label }}</span>
          </li>
        </ul>
      </section>

      <!-- Trip form on glass -->
      <div class="w-full">
        <div class="setup-card rounded-3xl p-4 sm:p-6">
          <div class="mb-2.5 flex items-center gap-3 sm:mb-5">
            <span class="hidden size-11 shrink-0 items-center justify-center rounded-2xl sm:flex bg-electric/15 text-electric ring-1 ring-electric/30">
              <AppIcon name="plane" :size="20" />
            </span>
            <div>
              <h2 class="text-lg font-semibold tracking-tight">{{ isFirst ? 'Create your trip' : 'New trip' }}</h2>
              <p class="hidden text-xs text-muted sm:block">Start a journey: set a budget and the currency you want totals in.</p>
            </div>
          </div>
          <TripForm
            :submit-label="isFirst ? 'Create trip' : 'Create and switch'"
            :busy="busy"
            :cancellable="!isFirst"
            @submit="create"
            @cancel="router.push('/dashboard')"
          />
        </div>
        <p v-if="isFirst" class="mt-3 text-center text-sm text-muted sm:mt-5">
          Just looking?
          <button type="button" class="font-medium text-electric hover:text-cloud" @click="useSample">Explore with sample data</button>
          <span class="mx-1.5 text-line" aria-hidden="true">|</span>
          <button type="button" class="font-medium text-electric hover:text-cloud" @click="restoreBackup">Restore a backup</button>
        </p>
      </div>
    </main>
  </div>
</template>

<style scoped>
.setup-plane {
  filter: brightness(0.5) saturate(0.9) hue-rotate(10deg);
}
:global(html.theme-bright) .setup-plane {
  filter: none;
  opacity: 0.85;
}
.setup-shade {
  background:
    radial-gradient(50rem 30rem at 60% 50%, color-mix(in srgb, var(--color-electric) 8%, transparent), transparent 70%),
    linear-gradient(to bottom, transparent 60%, color-mix(in srgb, var(--color-midnight) 70%, transparent));
}
.setup-gradient {
  background: linear-gradient(90deg, var(--color-accent), var(--color-electric));
  -webkit-background-clip: text;
  background-clip: text;
  color: transparent;
}
.setup-card {
  background: color-mix(in srgb, var(--color-navy) 72%, transparent);
  border: 1px solid color-mix(in srgb, var(--color-electric) 22%, transparent);
  backdrop-filter: blur(22px);
  box-shadow:
    0 30px 80px -30px rgb(0 0 0 / 0.75),
    0 0 0 1px rgb(255 255 255 / 0.03) inset,
    0 0 60px -20px color-mix(in srgb, var(--color-electric) 45%, transparent);
}
</style>
