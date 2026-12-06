<script setup lang="ts">
import type { PlanItem } from '@/types'
import { usePlansStore } from '@/stores/plans'
import { useUiStore } from '@/stores/ui'
import { formatMoney } from '@/services/money'
import { formatShortDate } from '@/services/dates'
import { priorityLabel } from '@/services/plans'
import AppIcon from '@/components/ui/AppIcon.vue'
import SampleBadge from '@/components/ui/SampleBadge.vue'

const props = defineProps<{ plan: PlanItem; compact?: boolean }>()
const plans = usePlansStore()
const ui = useUiStore()

async function toggle() {
  const willBeDone = !props.plan.done
  await plans.setDone(props.plan.id, willBeDone)
  if (willBeDone) ui.toast(`${props.plan.kind === 'buy' ? 'Bought' : 'Done'}: ${props.plan.title}`)
}

function addExpense() {
  const p = props.plan
  ui.openNewExpense({
    amount: p.estimate ?? undefined,
    currency: p.estimateCurrency ?? undefined,
    description: p.title,
    category: p.kind === 'buy' ? 'shopping' : 'entertainment',
  })
}

const priorityStyle: Record<PlanItem['priority'], string> = {
  must: 'bg-lime/15 text-lime',
  should: 'bg-electric/15 text-electric',
  nice: 'bg-cloud/8 text-muted',
}
</script>

<template>
  <div class="group flex items-center gap-3 rounded-2xl px-2 py-2 transition-colors hover:bg-navy-2/70 sm:px-3">
    <button
      type="button"
      role="checkbox"
      :aria-checked="plan.done"
      :aria-label="`${plan.done ? 'Uncheck' : 'Check'} ${plan.title}`"
      class="flex size-7 shrink-0 items-center justify-center rounded-full border-2 transition-colors"
      :class="plan.done ? 'border-accent bg-accent text-ink' : 'border-line hover:border-accent'"
      @click="toggle"
    >
      <AppIcon v-if="plan.done" name="check" :size="15" class="stroke-[3]" />
    </button>

    <button type="button" class="min-w-0 flex-1 text-left" @click="ui.openPlanEditor(plan.id)">
      <p class="flex items-center gap-2 text-sm font-medium" :class="{ 'text-muted line-through decoration-muted/60': plan.done }">
        <span class="truncate">{{ plan.title }}</span>
        <SampleBadge v-if="plan.isSample && !compact" />
      </p>
      <p class="mt-1 flex flex-wrap items-center gap-x-2 gap-y-1 text-xs text-muted">
        <span v-if="!plan.done" class="rounded-md px-1.5 py-0.5 text-[10px] font-semibold uppercase" :class="priorityStyle[plan.priority]">
          {{ priorityLabel(plan.priority) }}
        </span>
        <span class="flex items-center gap-1">
          <AppIcon :name="plan.kind === 'buy' ? 'bag' : 'map'" :size="12" />
          {{ plan.kind === 'buy' ? 'Buy' : 'Visit' }}
        </span>
        <span v-if="plan.plannedDate" class="flex items-center gap-1">
          <AppIcon name="calendar" :size="12" /> {{ formatShortDate(plan.plannedDate) }}
        </span>
        <span v-if="plan.estimate !== null && plan.estimateCurrency" class="num">≈ {{ formatMoney(plan.estimate, plan.estimateCurrency) }}</span>
      </p>
    </button>

    <button
      v-if="!compact"
      type="button"
      class="icon-btn shrink-0"
      :title="'Record as expense'"
      :aria-label="`Record ${plan.title} as an expense`"
      @click="addExpense"
    >
      <AppIcon name="receipt" :size="16" />
    </button>
  </div>
</template>
