<script setup lang="ts">
import { onBeforeUnmount, onMounted, ref } from 'vue'
import { useRouter } from 'vue-router'
import { useTripsStore } from '@/stores/trips'
import { useUiStore } from '@/stores/ui'
import { formatDateRange, tripStatus } from '@/services/dates'
import AppIcon from '@/components/ui/AppIcon.vue'
import StatusPill from '@/components/ui/StatusPill.vue'
import SampleBadge from '@/components/ui/SampleBadge.vue'

const trips = useTripsStore()
const ui = useUiStore()
const router = useRouter()
const open = ref(false)
const root = ref<HTMLElement | null>(null)

function onDocClick(e: MouseEvent) {
  if (root.value && !root.value.contains(e.target as Node)) open.value = false
}
function onKey(e: KeyboardEvent) {
  if (e.key === 'Escape') open.value = false
}
onMounted(() => {
  document.addEventListener('click', onDocClick)
  document.addEventListener('keydown', onKey)
})
onBeforeUnmount(() => {
  document.removeEventListener('click', onDocClick)
  document.removeEventListener('keydown', onKey)
})

async function choose(id: string) {
  open.value = false
  if (id !== trips.currentTrip?.id) {
    await trips.selectTrip(id)
    const t = trips.currentTrip
    if (t) ui.toast(`Switched to ${t.name}`, 'info')
  }
}

function go(path: string) {
  open.value = false
  router.push(path)
}
</script>

<template>
  <div ref="root" class="relative">
    <button
      type="button"
      class="flex max-w-full items-center gap-3 rounded-xl px-2 py-1.5 text-left transition-colors hover:bg-navy"
      :aria-expanded="open"
      aria-haspopup="listbox"
      @click="open = !open"
    >
      <div class="min-w-0">
        <p class="eyebrow !text-[10px]">Current trip</p>
        <p class="flex items-center gap-2 truncate text-sm font-semibold">
          <span class="truncate">{{ trips.currentTrip?.name }}</span>
          <AppIcon name="chevronDown" :size="16" class="text-muted" />
        </p>
      </div>
    </button>

    <Transition name="fade">
      <div
        v-if="open"
        class="absolute top-full left-0 z-40 mt-2 w-[min(22rem,calc(100vw-2rem))] rounded-2xl border border-line bg-navy p-2 shadow-2xl"
      >
        <ul role="listbox" aria-label="Trips" class="max-h-80 overflow-y-auto">
          <li v-for="t in trips.sortedTrips" :key="t.id">
            <button
              type="button"
              role="option"
              :aria-selected="t.id === trips.currentTrip?.id"
              class="flex w-full items-center gap-3 rounded-xl px-3 py-2.5 text-left hover:bg-navy-2"
              @click="choose(t.id)"
            >
              <div class="min-w-0 flex-1">
                <p class="flex items-center gap-2 truncate text-sm font-medium">
                  <span class="truncate">{{ t.name }}</span>
                  <SampleBadge v-if="t.isSample" />
                </p>
                <p class="mt-0.5 flex items-center gap-2 text-xs text-muted">
                  <StatusPill :status="tripStatus(t)" />
                  {{ formatDateRange(t.startDate, t.endDate) }}
                </p>
              </div>
              <AppIcon v-if="t.id === trips.currentTrip?.id" name="check" class="text-lime" />
            </button>
          </li>
        </ul>
        <div class="mt-1 grid grid-cols-2 gap-1 border-t border-line pt-2">
          <button type="button" class="btn btn-ghost btn-sm justify-start" @click="go('/setup?new=1')">
            <AppIcon name="plus" :size="15" /> New trip
          </button>
          <button type="button" class="btn btn-ghost btn-sm justify-start" @click="go('/settings')">
            <AppIcon name="settings" :size="15" /> Manage trips
          </button>
        </div>
      </div>
    </Transition>
  </div>
</template>
