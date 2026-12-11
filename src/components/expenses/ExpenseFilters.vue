<script setup lang="ts">
import { computed } from 'vue'
import type { ExpenseFilterState } from '@/types'
import { CATEGORIES, PAYMENT_METHODS } from '@/constants/categories'
import { CURRENCY_CODES } from '@/constants/currencies'
import AppIcon from '@/components/ui/AppIcon.vue'

const model = defineModel<ExpenseFilterState>({ required: true })
const active = computed(() => Object.values(model.value).some((v) => v !== ''))

function set<K extends keyof ExpenseFilterState>(key: K, value: string) {
  model.value = { ...model.value, [key]: value }
}
const val = (e: Event) => (e.target as HTMLInputElement | HTMLSelectElement).value

function clear() {
  model.value = { search: '', category: '', paymentMethod: '', currency: '', from: '', to: '' }
}
</script>

<template>
  <div class="space-y-3">
    <div class="relative">
      <AppIcon name="search" :size="16" class="pointer-events-none absolute top-1/2 left-3 -translate-y-1/2 text-muted" />
      <input
        id="expense-search"
        :value="model.search"
        type="search"
        class="input pl-9"
        placeholder="Search description or notes"
        aria-label="Search expenses"
        @input="set('search', val($event))"
      />
    </div>
    <div class="grid grid-cols-2 gap-3 sm:grid-cols-3 lg:grid-cols-5">
      <div>
        <label for="f-cat" class="label">Category</label>
        <select id="f-cat" :value="model.category" class="input" @change="set('category', val($event))">
          <option value="">All</option>
          <option v-for="c in CATEGORIES" :key="c.id" :value="c.id">{{ c.label }}</option>
        </select>
      </div>
      <div>
        <label for="f-pay" class="label">Payment</label>
        <select id="f-pay" :value="model.paymentMethod" class="input" @change="set('paymentMethod', val($event))">
          <option value="">All</option>
          <option v-for="p in PAYMENT_METHODS" :key="p.id" :value="p.id">{{ p.label }}</option>
        </select>
      </div>
      <div>
        <label for="f-cur" class="label">Paid in</label>
        <select id="f-cur" :value="model.currency" class="input" @change="set('currency', val($event))">
          <option value="">All currencies</option>
          <option v-for="c in CURRENCY_CODES" :key="c" :value="c">{{ c }}</option>
        </select>
      </div>
      <div>
        <label for="f-from" class="label">From</label>
        <input id="f-from" :value="model.from" type="date" class="input" @change="set('from', val($event))" />
      </div>
      <div>
        <label for="f-to" class="label">To</label>
        <input id="f-to" :value="model.to" type="date" class="input" :min="model.from || undefined" @change="set('to', val($event))" />
      </div>
    </div>
    <button v-if="active" type="button" class="btn btn-ghost btn-sm -ml-2" @click="clear">
      <AppIcon name="close" :size="14" /> Clear filters
    </button>
  </div>
</template>
