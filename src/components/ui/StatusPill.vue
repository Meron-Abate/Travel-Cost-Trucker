<script setup lang="ts">
import type { TripStatus } from '@/types'

defineProps<{ status: TripStatus }>()
const styles: Record<TripStatus, string> = {
  active: 'bg-lime/12 text-lime',
  upcoming: 'bg-electric/12 text-electric',
  completed: 'bg-cloud/8 text-muted',
}
</script>

<template>
  <span class="inline-flex h-5 items-center rounded-full px-2 text-[11px] font-semibold capitalize" :class="styles[status]">
    {{ status }}
  </span>
</template>
