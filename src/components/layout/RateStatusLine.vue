<script setup lang="ts">
import { computed } from 'vue'
import { useRatesStore } from '@/stores/rates'
import { useOnline } from '@/composables/useOnline'
import { formatRelative } from '@/services/dates'
import AppIcon from '@/components/ui/AppIcon.vue'
import RateBadge from '@/components/ui/RateBadge.vue'

const rates = useRatesStore()
const online = useOnline()
const updated = computed(() => (rates.snapshot ? formatRelative(rates.snapshot.fetchedAt) : 'never'))
</script>

<template>
  <div class="space-y-2 text-xs">
    <div class="flex items-center justify-between">
      <span class="flex items-center gap-1.5 font-medium" :class="online ? 'text-cloud' : 'text-warn'">
        <span v-if="online" class="size-1.5 rounded-full bg-lime" />
        <AppIcon v-else name="wifiOff" :size="14" />
        {{ online ? 'Online' : 'Offline' }}
      </span>
      <RateBadge :kind="rates.onlineStatus" />
    </div>
    <div class="flex items-center justify-between text-muted">
      <span>Rates {{ updated }}</span>
      <button
        type="button"
        class="flex items-center gap-1 font-medium text-electric hover:text-cloud disabled:opacity-40"
        :disabled="!online || rates.refreshing"
        @click="rates.refresh()"
      >
        <AppIcon name="refresh" :size="13" :class="{ 'animate-spin': rates.refreshing }" />
        Refresh
      </button>
    </div>
  </div>
</template>
