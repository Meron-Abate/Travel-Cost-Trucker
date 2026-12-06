<script setup lang="ts">
import { computed } from 'vue'
import type { CurrencyCode } from '@/types'
import { useRatesStore } from '@/stores/rates'
import { useOnline } from '@/composables/useOnline'
import { RATE_PROVIDER } from '@/services/rateProvider'
import { formatRate } from '@/services/money'
import { formatRelative, formatTimestamp } from '@/services/dates'
import AppIcon from '@/components/ui/AppIcon.vue'
import RateBadge from '@/components/ui/RateBadge.vue'

const props = defineProps<{ from: CurrencyCode; to: CurrencyCode; selected: boolean }>()
defineEmits<{ select: [] }>()

const rates = useRatesStore()
const online = useOnline()
const rate = computed(() => rates.onlineRate(props.from, props.to))
</script>

<template>
  <section
    class="card cursor-pointer p-4 transition-shadow"
    :class="selected ? 'ring-2 ring-electric' : 'hover:border-muted/40'"
    role="radio"
    :aria-checked="selected"
    tabindex="0"
    @click="$emit('select')"
    @keydown.enter.space.prevent="$emit('select')"
  >
    <div class="flex items-center justify-between gap-2">
      <h3 class="text-sm font-semibold">Online rate</h3>
      <RateBadge :kind="rates.onlineStatus" />
    </div>
    <p class="num mt-3 text-xl font-semibold">
      <template v-if="rate !== null">1 {{ from }} = {{ formatRate(rate) }} {{ to }}</template>
      <span v-else class="text-base text-muted">Not available</span>
    </p>
    <p v-if="rate !== null && from !== to" class="num mt-0.5 text-xs text-muted">1 {{ to }} = {{ formatRate(1 / rate) }} {{ from }}</p>

    <div class="mt-3 space-y-1 text-xs text-muted">
      <template v-if="rates.snapshot">
        <p>Published {{ formatTimestamp(rates.snapshot.providerUpdatedAt) }}</p>
        <p>Downloaded {{ formatRelative(rates.snapshot.fetchedAt) }}</p>
      </template>
      <p v-else>No online rates saved on this device yet.</p>
      <p v-if="rates.onlineStatus === 'outdated'" class="text-warn">These rates are more than a day old. Refresh when you're online.</p>
      <p v-if="rates.lastError" class="text-danger" role="alert">{{ rates.lastError }}</p>
    </div>

    <div class="mt-3 flex items-center justify-between gap-2 border-t border-line pt-3">
      <a :href="RATE_PROVIDER.attributionUrl" target="_blank" rel="noopener" class="text-[11px] text-muted hover:text-cloud" @click.stop>
        Rates by {{ RATE_PROVIDER.name }}
      </a>
      <button
        type="button"
        class="btn btn-secondary btn-sm"
        :disabled="!online || rates.refreshing"
        :title="online ? 'Download the latest rates' : 'Unavailable offline'"
        @click.stop="rates.refresh()"
      >
        <AppIcon name="refresh" :size="14" :class="{ 'animate-spin': rates.refreshing }" />
        {{ rates.refreshing ? 'Refreshing…' : 'Refresh' }}
      </button>
    </div>
  </section>
</template>
