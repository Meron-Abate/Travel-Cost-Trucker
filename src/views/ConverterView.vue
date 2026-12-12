<script setup lang="ts">
import { computed, onBeforeUnmount, ref, watch } from 'vue'
import type { CurrencyCode, CurrencyPair, RateChoice } from '@/types'
import { CURRENCY_CODES, currencyName } from '@/constants/currencies'
import { useSettingsStore } from '@/stores/settings'
import { useRatesStore } from '@/stores/rates'
import { useUiStore } from '@/stores/ui'
import { convertAmount } from '@/services/conversion'
import { formatMoney, formatNumber, formatRate, parseAmount } from '@/services/money'
import { currencyDecimals } from '@/constants/currencies'
import AppIcon from '@/components/ui/AppIcon.vue'
import CurrencySelect from '@/components/ui/CurrencySelect.vue'
import RateBadge from '@/components/ui/RateBadge.vue'
import OnlineRateCard from '@/components/converter/OnlineRateCard.vue'
import CustomRateCard from '@/components/converter/CustomRateCard.vue'

const settings = useSettingsStore()
const rates = useRatesStore()
const ui = useUiStore()

const saved = settings.settings.converter
const from = ref<CurrencyCode>(saved.from)
const to = ref<CurrencyCode>(saved.to)
const amountText = ref(saved.amount)
const source = ref<RateChoice>(saved.source)

// Persist the converter state so it reopens exactly as it was left.
let saveTimer: ReturnType<typeof setTimeout> | undefined
let dirty = false
function persist() {
  clearTimeout(saveTimer)
  if (!dirty) return
  dirty = false
  void settings.update({ converter: { from: from.value, to: to.value, amount: amountText.value, source: source.value } })
}
watch([from, to, amountText, source], () => {
  dirty = true
  clearTimeout(saveTimer)
  saveTimer = setTimeout(persist, 400)
})
onBeforeUnmount(persist)

const amount = computed(() => parseAmount(amountText.value))
const resolved = computed(() => rates.getRate(from.value, to.value, source.value))
const result = computed(() =>
  amount.value !== null && resolved.value ? convertAmount(amount.value, resolved.value.rate, to.value) : null,
)
const badgeKind = computed(() =>
  resolved.value?.source === 'online' ? rates.onlineStatus : (resolved.value?.source ?? 'unavailable'),
)

function swap() {
  ;[from.value, to.value] = [to.value, from.value]
  if (result.value !== null) amountText.value = String(result.value)
}

const pair = computed<CurrencyPair>(() => ({ from: from.value, to: to.value }))
const isFavorite = computed(() => settings.isFavorite(pair.value))

function applyPair(p: CurrencyPair) {
  from.value = p.from
  to.value = p.to
}

async function toggleFavorite() {
  const wasFav = isFavorite.value
  await settings.toggleFavorite(pair.value)
  ui.toast(wasFav ? 'Pair removed from favourites' : `${from.value} → ${to.value} saved to favourites`, 'info')
}

const others = computed(() =>
  CURRENCY_CODES.filter((c) => c !== from.value).map((code) => {
    const r = rates.getRate(from.value, code, source.value)
    return { code, rate: r, value: amount.value !== null && r ? convertAmount(amount.value, r.rate, code) : null }
  }),
)

function addAsExpense() {
  if (amount.value === null || amount.value <= 0) return
  ui.openNewExpense({ amount: amount.value, currency: from.value, rateChoice: source.value })
}
</script>

<template>
  <div class="space-y-5">
    <h1 class="text-2xl font-semibold tracking-tight">Currency converter</h1>

    <!-- Favourite pairs -->
    <div v-if="settings.settings.favoritePairs.length" class="-mx-4 flex gap-2 overflow-x-auto px-4 pb-1 md:mx-0 md:flex-wrap md:px-0">
      <button
        v-for="p in settings.settings.favoritePairs"
        :key="`${p.from}-${p.to}`"
        type="button"
        class="chip shrink-0"
        :class="{ 'chip-active': p.from === from && p.to === to }"
        @click="applyPair(p)"
      >
        <AppIcon name="star" :size="12" class="text-lime" />
        {{ p.from }} → {{ p.to }}
      </button>
    </div>

    <div class="grid gap-5 lg:grid-cols-5">
      <!-- Converter -->
      <section class="card p-5 sm:p-6 lg:col-span-3" data-tour="conv-amount">
        <label for="conv-amount" class="label">Amount</label>
        <div class="grid grid-cols-[minmax(0,1fr)_6.5rem] gap-2 min-[380px]:grid-cols-[minmax(0,1fr)_7.5rem]">
          <input
            id="conv-amount"
            v-model="amountText"
            class="input num h-14 text-2xl font-semibold"
            inputmode="decimal"
            placeholder="0.00"
            autocomplete="off"
          />
          <CurrencySelect v-model="from" compact label="From currency" class="[&_select]:h-14" />
        </div>

        <div class="my-3 flex items-center gap-3">
          <div class="h-px flex-1 bg-line" />
          <button type="button" class="icon-btn border border-line" aria-label="Swap currencies" title="Swap currencies" @click="swap">
            <AppIcon name="swap" :size="16" />
          </button>
          <div class="h-px flex-1 bg-line" />
        </div>

        <div class="grid grid-cols-[minmax(0,1fr)_6.5rem] gap-2 min-[380px]:grid-cols-[minmax(0,1fr)_7.5rem]">
          <div class="flex h-14 min-w-0 items-center rounded-xl border border-line bg-midnight/50 px-3" aria-live="polite">
            <span class="num truncate text-2xl font-semibold" :class="result === null ? 'text-muted' : 'text-lime'">
              {{ result !== null ? formatNumber(result, currencyDecimals(to)) : '—' }}
            </span>
          </div>
          <CurrencySelect v-model="to" compact label="To currency" class="[&_select]:h-14" />
        </div>
        <p class="mt-2 text-xs text-muted">{{ currencyName(from) }} to {{ currencyName(to) }}</p>

        <div class="mt-4 flex flex-wrap items-center gap-2 rounded-xl bg-midnight/60 px-3 py-2.5 text-sm">
          <template v-if="resolved">
            <span class="num">1 {{ from }} = {{ formatRate(resolved.rate) }} {{ to }}</span>
            <RateBadge :kind="badgeKind" />
          </template>
          <span v-else class="text-warn">
            {{ source === 'custom' ? `No custom rate for ${from} → ${to}. Set one below.` : 'No online rate available. Refresh when online, or use a custom rate.' }}
          </span>
        </div>

        <div class="mt-5 grid grid-cols-[auto_1fr] gap-2 sm:flex sm:justify-end" data-tour="conv-actions">
          <button
            type="button"
            class="btn btn-secondary"
            :aria-pressed="isFavorite"
            :disabled="from === to"
            @click="toggleFavorite"
          >
            <AppIcon name="star" :size="16" :class="isFavorite ? 'fill-lime text-lime' : ''" />
            <span>{{ isFavorite ? 'Saved pair' : 'Save pair' }}</span>
          </button>
          <button type="button" class="btn btn-primary" :disabled="amount === null || amount <= 0 || !resolved" @click="addAsExpense">
            <AppIcon name="plus" :size="16" /> Add as expense
          </button>
        </div>
        <p v-if="amount !== null && amount > 0 && resolved" class="mt-2 text-right text-xs text-muted">
          Records {{ formatMoney(amount, from) }} with your {{ source }} rate.
        </p>
      </section>

      <!-- Rate sources -->
      <div class="space-y-3 lg:col-span-2" role="radiogroup" aria-label="Rate source" data-tour="conv-source">
        <p class="eyebrow">Rate source</p>
        <OnlineRateCard :from="from" :to="to" :selected="source === 'online'" @select="source = 'online'" />
        <CustomRateCard :from="from" :to="to" :selected="source === 'custom'" @select="source = 'custom'" />
      </div>
    </div>

    <!-- All currencies -->
    <section class="card p-5">
      <div class="flex flex-wrap items-baseline justify-between gap-2">
        <h2 class="text-sm font-semibold">
          {{ amount !== null ? formatMoney(amount, from) : `1 ${from}` }} in other currencies
        </h2>
        <span class="text-xs text-muted">{{ source === 'online' ? 'Online rates' : 'Custom rates' }}</span>
      </div>
      <ul class="mt-3 grid gap-x-6 sm:grid-cols-2 lg:grid-cols-3">
        <li v-for="o in others" :key="o.code" class="flex items-center justify-between border-b border-line py-2.5 text-sm">
          <button type="button" class="font-medium hover:text-electric" @click="to = o.code">{{ o.code }}</button>
          <span class="num" :class="o.value === null ? 'text-muted' : ''">
            {{ o.value !== null ? formatNumber(o.value, currencyDecimals(o.code)) : 'No rate' }}
          </span>
        </li>
      </ul>
    </section>
  </div>
</template>
