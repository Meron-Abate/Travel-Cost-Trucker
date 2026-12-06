<script setup lang="ts">
import { computed, ref, watch } from 'vue'
import type { CurrencyCode } from '@/types'
import { useRatesStore } from '@/stores/rates'
import { useUiStore } from '@/stores/ui'
import { rateDifference } from '@/services/conversion'
import { formatPercent, formatRate, parseAmount } from '@/services/money'
import { formatTimestamp } from '@/services/dates'
import AppIcon from '@/components/ui/AppIcon.vue'

const props = defineProps<{ from: CurrencyCode; to: CurrencyCode; selected: boolean }>()
const emit = defineEmits<{ select: [] }>()

const rates = useRatesStore()
const ui = useUiStore()
const match = computed(() => rates.customRate(props.from, props.to))
const online = computed(() => rates.onlineRate(props.from, props.to))
const diff = computed(() => (match.value && online.value ? rateDifference(match.value.rate, online.value) : null))

const editing = ref(false)
const text = ref('')
const error = ref<string | null>(null)

watch(
  () => [props.from, props.to],
  () => {
    editing.value = false
    error.value = null
  },
)

function startEdit() {
  text.value = match.value ? String(match.value.rate) : online.value ? String(online.value) : ''
  error.value = null
  editing.value = true
}

async function save() {
  const v = parseAmount(text.value)
  if (v === null || v <= 0) {
    error.value = 'Enter a rate greater than zero.'
    return
  }
  try {
    await rates.saveCustomRate(props.from, props.to, v)
    editing.value = false
    emit('select')
    ui.toast(`Custom rate saved: 1 ${props.from} = ${formatRate(v)} ${props.to}`)
  } catch (err) {
    error.value = err instanceof Error ? err.message : 'Could not save.'
  }
}

async function remove() {
  const m = match.value
  if (!m) return
  const ok = await ui.confirm({
    title: 'Delete custom rate?',
    message: `Your rate for ${m.record.from} → ${m.record.to} will be deleted. Expenses already recorded keep the rate they were saved with.`,
    confirmLabel: 'Delete',
    danger: true,
  })
  if (!ok) return
  await rates.deleteCustomRate(m.record.id)
  ui.toast('Custom rate deleted')
}
</script>

<template>
  <section
    class="card cursor-pointer p-4 transition-shadow"
    :class="selected ? 'ring-2 ring-electric' : 'hover:border-muted/40'"
    role="radio"
    :aria-checked="selected"
    tabindex="0"
    @click="emit('select')"
    @keydown.self.enter.space.prevent="emit('select')"
  >
    <div class="flex items-center justify-between gap-2">
      <h3 class="text-sm font-semibold">Custom rate</h3>
      <span v-if="match?.inverted" class="text-[11px] text-muted">from your {{ to }} → {{ from }} rate</span>
    </div>

    <form v-if="editing" class="mt-3" @submit.prevent="save" @click.stop>
      <div class="flex items-center gap-2">
        <span class="num shrink-0 text-sm text-muted">1 {{ from }} =</span>
        <input v-model="text" class="input num h-10 min-w-0 flex-1" inputmode="decimal" aria-label="Custom rate" autofocus />
        <span class="num shrink-0 text-sm text-muted">{{ to }}</span>
      </div>
      <p v-if="error" class="field-error">{{ error }}</p>
      <div class="mt-3 flex justify-end gap-2">
        <button type="button" class="btn btn-ghost btn-sm" @click="editing = false">Cancel</button>
        <button type="submit" class="btn btn-primary btn-sm">Save rate</button>
      </div>
    </form>

    <template v-else>
      <p class="num mt-3 text-xl font-semibold">
        <template v-if="match">1 {{ from }} = {{ formatRate(match.rate) }} {{ to }}</template>
        <span v-else class="text-base text-muted">None saved</span>
      </p>
      <p v-if="match" class="num mt-0.5 text-xs text-muted">1 {{ to }} = {{ formatRate(1 / match.rate) }} {{ from }}</p>
      <div class="mt-3 space-y-1 text-xs text-muted">
        <p v-if="match">Saved {{ formatTimestamp(match.record.updatedAt) }}</p>
        <p v-else>Enter the rate you actually get at an exchange office or bank.</p>
        <p v-if="diff !== null" class="num">{{ diff >= 0 ? '+' : '' }}{{ formatPercent(diff, 1) }} vs. online rate</p>
      </div>
      <div class="mt-3 flex items-center justify-end gap-2 border-t border-line pt-3">
        <button v-if="match && !match.inverted" type="button" class="icon-btn" aria-label="Delete custom rate" @click.stop="remove">
          <AppIcon name="trash" :size="15" />
        </button>
        <button type="button" class="btn btn-secondary btn-sm" :disabled="from === to" @click.stop="startEdit">
          <AppIcon :name="match && !match.inverted ? 'edit' : 'plus'" :size="14" />
          {{ match && !match.inverted ? 'Edit' : 'Set rate' }}
        </button>
      </div>
    </template>
  </section>
</template>
