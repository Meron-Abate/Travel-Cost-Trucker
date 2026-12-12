<script setup lang="ts">
import { CURRENCIES } from '@/constants/currencies'
import type { CurrencyCode } from '@/types'
import AppIcon from './AppIcon.vue'

defineProps<{ label?: string; id?: string; disabled?: boolean; compact?: boolean }>()
const model = defineModel<CurrencyCode>({ required: true })
</script>

<template>
  <div class="relative">
    <select
      :id="id"
      v-model="model"
      :aria-label="label ?? 'Currency'"
      :disabled="disabled"
      class="input cursor-pointer appearance-none pr-9 font-semibold max-sm:h-10"
    >
      <option v-for="c in CURRENCIES" :key="c.code" :value="c.code">
        {{ compact ? c.code : `${c.code} · ${c.name}` }}
      </option>
    </select>
    <AppIcon name="chevronDown" :size="16" class="pointer-events-none absolute top-1/2 right-3 -translate-y-1/2 text-muted" />
  </div>
</template>
