<script setup lang="ts">
import { ref } from 'vue'
import type { CurrencyCode, CustomRate } from '@/types'
import { useRatesStore } from '@/stores/rates'
import { useUiStore } from '@/stores/ui'
import { formatRate, parseAmount } from '@/services/money'
import { formatTimestamp } from '@/services/dates'
import AppIcon from '@/components/ui/AppIcon.vue'
import CurrencySelect from '@/components/ui/CurrencySelect.vue'

const rates = useRatesStore()
const ui = useUiStore()

const from = ref<CurrencyCode>('USD')
const to = ref<CurrencyCode>('ETB')
const rateText = ref('')
const error = ref<string | null>(null)
const editingId = ref<string | null>(null)
const editText = ref('')

async function add() {
  error.value = null
  const v = parseAmount(rateText.value)
  if (from.value === to.value) return void (error.value = 'Choose two different currencies.')
  if (v === null || v <= 0) return void (error.value = 'Enter a rate greater than zero.')
  const existed = rates.customRates.some((r) => r.from === from.value && r.to === to.value)
  await rates.saveCustomRate(from.value, to.value, v)
  rateText.value = ''
  ui.toast(`${existed ? 'Updated' : 'Saved'} 1 ${from.value} = ${formatRate(v)} ${to.value}`)
}

function startEdit(r: CustomRate) {
  editingId.value = r.id
  editText.value = String(r.rate)
}

async function saveEdit(r: CustomRate) {
  const v = parseAmount(editText.value)
  if (v === null || v <= 0) {
    ui.toast('Enter a rate greater than zero.', 'error')
    return
  }
  await rates.saveCustomRate(r.from, r.to, v)
  editingId.value = null
  ui.toast('Custom rate updated')
}

async function remove(r: CustomRate) {
  const ok = await ui.confirm({
    title: 'Delete custom rate?',
    message: `1 ${r.from} = ${formatRate(r.rate)} ${r.to} will be deleted. Recorded expenses keep their saved rates.`,
    confirmLabel: 'Delete',
    danger: true,
  })
  if (ok) {
    await rates.deleteCustomRate(r.id)
    ui.toast('Custom rate deleted')
  }
}
</script>

<template>
  <div>
    <ul v-if="rates.sortedCustomRates.length" class="divide-y divide-line">
      <li v-for="r in rates.sortedCustomRates" :key="r.id" class="flex flex-wrap items-center gap-3 py-3">
        <div class="min-w-0 flex-1">
          <p class="num text-sm font-medium">
            1 {{ r.from }} =
            <template v-if="editingId !== r.id">{{ formatRate(r.rate) }}</template>
            <input
              v-else
              v-model="editText"
              class="input num mx-1 inline-block h-8 w-32"
              inputmode="decimal"
              aria-label="Rate"
              autofocus
              @keydown.enter.prevent="saveEdit(r)"
              @keydown.esc="editingId = null"
            />
            {{ r.to }}
          </p>
          <p class="num mt-0.5 text-xs text-muted">
            1 {{ r.to }} = {{ formatRate(1 / r.rate) }} {{ r.from }} · updated {{ formatTimestamp(r.updatedAt) }}
          </p>
        </div>
        <div class="flex gap-1">
          <template v-if="editingId === r.id">
            <button type="button" class="btn btn-ghost btn-sm" @click="editingId = null">Cancel</button>
            <button type="button" class="btn btn-primary btn-sm" @click="saveEdit(r)">Save</button>
          </template>
          <template v-else>
            <button type="button" class="icon-btn" :aria-label="`Edit ${r.from} to ${r.to}`" @click="startEdit(r)">
              <AppIcon name="edit" :size="15" />
            </button>
            <button type="button" class="icon-btn hover:!text-danger" :aria-label="`Delete ${r.from} to ${r.to}`" @click="remove(r)">
              <AppIcon name="trash" :size="15" />
            </button>
          </template>
        </div>
      </li>
    </ul>
    <p v-else class="py-2 text-sm text-muted">No custom rates yet.</p>

    <form class="mt-4 rounded-xl border border-line bg-midnight/50 p-3" @submit.prevent="add">
      <p class="mb-2 text-xs font-medium text-muted">Add or update a rate</p>
      <div class="grid grid-cols-[auto_1fr] items-center gap-2 sm:grid-cols-[auto_6.5rem_auto_1fr_6.5rem_auto]">
        <span class="text-sm text-muted">1</span>
        <CurrencySelect v-model="from" compact label="From currency" />
        <span class="text-sm text-muted">=</span>
        <input v-model="rateText" class="input num" inputmode="decimal" placeholder="Rate" aria-label="Rate" />
        <span class="sm:hidden" />
        <CurrencySelect v-model="to" compact label="To currency" />
        <button type="submit" class="btn btn-primary col-span-2 sm:col-span-1">Save</button>
      </div>
      <p v-if="error" class="field-error">{{ error }}</p>
    </form>
  </div>
</template>
