<script setup lang="ts">
import { ref, watch } from 'vue'
import type { PlanKind, PlanPriority, Trip } from '@/types'
import { usePlansStore } from '@/stores/plans'
import { useUiStore } from '@/stores/ui'
import { PRIORITIES } from '@/services/plans'
import AppIcon from '@/components/ui/AppIcon.vue'
import SegmentedControl from '@/components/ui/SegmentedControl.vue'

/** One line, one tap: type a name and press Enter. Details can be added later by tapping the item. */
const props = defineProps<{ trip: Trip; kind?: PlanKind }>()
const plans = usePlansStore()
const ui = useUiStore()

const kind = ref<PlanKind>(props.kind ?? 'buy')
const priority = ref<PlanPriority>('should')
const title = ref('')
const input = ref<HTMLInputElement | null>(null)

watch(
  () => props.kind,
  (k) => k && (kind.value = k),
)

async function add() {
  if (!title.value.trim()) return input.value?.focus()
  await plans.addPlan({
    tripId: props.trip.id,
    title: title.value,
    kind: kind.value,
    priority: priority.value,
    estimate: null,
    estimateCurrency: null,
    plannedDate: null,
    notes: '',
    isSample: props.trip.isSample,
  })
  title.value = ''
  input.value?.focus()
}
</script>

<template>
  <form class="space-y-3" @submit.prevent="add">
    <div class="flex flex-wrap items-center gap-2">
      <SegmentedControl
        v-model="kind"
        size="sm"
        label="Type"
        :options="[
          { value: 'buy', label: 'To buy' },
          { value: 'visit', label: 'To visit & do' },
        ]"
      />
      <div class="flex gap-1" role="radiogroup" aria-label="Priority">
        <button
          v-for="p in PRIORITIES"
          :key="p.id"
          type="button"
          role="radio"
          :aria-checked="priority === p.id"
          class="chip h-8 px-2.5"
          :class="{ 'chip-active': priority === p.id }"
          @click="priority = p.id"
        >
          {{ p.label }}
        </button>
      </div>
    </div>
    <div class="flex gap-2">
      <input
        ref="input"
        v-model="title"
        class="input h-12 flex-1 text-base"
        :placeholder="kind === 'buy' ? 'e.g. Dates for the family' : 'e.g. Burj Khalifa at sunset'"
        :aria-label="kind === 'buy' ? 'Something to buy' : 'Somewhere to visit'"
        maxlength="100"
      />
      <button type="submit" class="btn btn-primary h-12 px-4" :disabled="!title.trim()">
        <AppIcon name="plus" /> <span class="hidden sm:inline">Add</span>
      </button>
    </div>
    <button type="button" class="text-xs font-medium text-electric hover:text-cloud" @click="ui.openPlanEditor(null)">
      + Add with cost, date and notes
    </button>
  </form>
</template>
