<script setup lang="ts">
import { computed, ref } from 'vue'
import type { CurrencyCode, PlanInput, PlanItem, PlanKind, PlanPriority, Trip } from '@/types'
import { PRIORITIES } from '@/services/plans'
import { parseAmount } from '@/services/money'
import AppIcon from '@/components/ui/AppIcon.vue'
import CurrencySelect from '@/components/ui/CurrencySelect.vue'
import SegmentedControl from '@/components/ui/SegmentedControl.vue'

const props = defineProps<{ trip: Trip; existing: PlanItem | null; busy?: boolean }>()
const emit = defineEmits<{ submit: [input: PlanInput]; cancel: []; delete: [] }>()

const ex = props.existing
const title = ref(ex?.title ?? '')
const kind = ref<PlanKind>(ex?.kind ?? 'buy')
const priority = ref<PlanPriority>(ex?.priority ?? 'should')
const estimateText = ref(ex?.estimate != null ? String(ex.estimate) : '')
const estimateCurrency = ref<CurrencyCode>(ex?.estimateCurrency ?? props.trip.localCurrency ?? props.trip.currency)
const plannedDate = ref(ex?.plannedDate ?? '')
const notes = ref(ex?.notes ?? '')
const submitted = ref(false)

const estimate = computed(() => parseAmount(estimateText.value))
const errors = computed(() => ({
  title: title.value.trim() ? null : 'Give it a name.',
  estimate: estimateText.value.trim() && estimate.value === null ? 'Enter a valid amount, or leave it empty.' : null,
}))

function submit() {
  submitted.value = true
  if (errors.value.title || errors.value.estimate) return
  emit('submit', {
    tripId: ex?.tripId ?? props.trip.id,
    title: title.value,
    kind: kind.value,
    priority: priority.value,
    estimate: estimate.value,
    estimateCurrency: estimate.value !== null ? estimateCurrency.value : null,
    plannedDate: plannedDate.value || null,
    notes: notes.value,
    isSample: ex?.isSample ?? props.trip.isSample,
  })
}
</script>

<template>
  <form class="space-y-5" novalidate @submit.prevent="submit">
    <SegmentedControl
      v-model="kind"
      label="Type"
      :options="[
        { value: 'buy', label: 'To buy' },
        { value: 'visit', label: 'To visit & do' },
      ]"
    />
    <div>
      <label for="plan-title" class="label">{{ kind === 'buy' ? 'What to buy' : 'Where to go / what to do' }}</label>
      <input id="plan-title" v-model="title" class="input" maxlength="100" autocomplete="off" autofocus />
      <p v-if="submitted && errors.title" class="field-error">{{ errors.title }}</p>
    </div>
    <fieldset>
      <legend class="label">Priority</legend>
      <div class="grid grid-cols-3 gap-2">
        <button
          v-for="p in PRIORITIES"
          :key="p.id"
          type="button"
          class="chip justify-center"
          :class="{ 'chip-active': priority === p.id }"
          :aria-pressed="priority === p.id"
          @click="priority = p.id"
        >
          {{ p.label }}
        </button>
      </div>
    </fieldset>
    <div>
      <label for="plan-est" class="label">Estimated cost (optional)</label>
      <div class="grid grid-cols-[1fr_7.5rem] gap-2">
        <input id="plan-est" v-model="estimateText" class="input num" inputmode="decimal" placeholder="0.00" autocomplete="off" />
        <CurrencySelect v-model="estimateCurrency" compact label="Estimate currency" />
      </div>
      <p v-if="submitted && errors.estimate" class="field-error">{{ errors.estimate }}</p>
    </div>
    <div>
      <label for="plan-date" class="label">Planned date (optional)</label>
      <input id="plan-date" v-model="plannedDate" type="date" class="input" :min="trip.startDate" />
    </div>
    <div>
      <label for="plan-notes" class="label">Notes (optional)</label>
      <textarea id="plan-notes" v-model="notes" rows="2" class="input h-auto py-2" maxlength="500" placeholder="Where to find it, opening hours, size…" />
    </div>
    <div class="flex flex-col-reverse gap-2 border-t border-line pt-4 sm:flex-row sm:items-center">
      <button v-if="ex" type="button" class="btn btn-danger sm:mr-auto" @click="emit('delete')">
        <AppIcon name="trash" :size="16" /> Delete
      </button>
      <button type="button" class="btn btn-secondary" @click="emit('cancel')">Cancel</button>
      <button type="submit" class="btn btn-primary" :disabled="busy">{{ ex ? 'Save changes' : 'Add to plans' }}</button>
    </div>
  </form>
</template>
