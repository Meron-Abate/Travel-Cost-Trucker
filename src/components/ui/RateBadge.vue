<script setup lang="ts">
import { computed } from 'vue'
import type { OnlineRateStatus } from '@/stores/rates'
import type { RateSource } from '@/types'

/**
 * One badge vocabulary for every place a rate appears:
 * Live / Cached / Outdated / Unavailable (online), Custom (user-entered), Same currency.
 */
const props = defineProps<{ kind: OnlineRateStatus | RateSource }>()

const meta = computed(() => {
  switch (props.kind) {
    case 'live':
      return { label: 'Live', cls: 'bg-lime/12 text-lime ring-lime/25' }
    case 'cached':
      return { label: 'Cached', cls: 'bg-electric/12 text-electric ring-electric/25' }
    case 'online':
      return { label: 'Online rate', cls: 'bg-electric/12 text-electric ring-electric/25' }
    case 'outdated':
      return { label: 'Outdated', cls: 'bg-warn/12 text-warn ring-warn/30' }
    case 'unavailable':
      return { label: 'Unavailable', cls: 'bg-danger/12 text-danger ring-danger/30' }
    case 'custom':
      return { label: 'Custom rate', cls: 'bg-cloud/8 text-cloud ring-cloud/20' }
    default:
      return { label: 'No conversion', cls: 'bg-cloud/5 text-muted ring-line' }
  }
})
</script>

<template>
  <span class="inline-flex h-5 items-center rounded-md px-1.5 text-[11px] font-semibold ring-1 ring-inset" :class="meta.cls">
    {{ meta.label }}
  </span>
</template>
