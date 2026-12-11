<script setup lang="ts">
import { computed, ref, watch } from 'vue'
import type { CurrencyCode, Expense, ExpenseCategory, ExpenseDraft, ExpenseInput, PaymentMethod, RateChoice, RateSource, Trip } from '@/types'
import { CATEGORIES, PAYMENT_METHODS, categoryLabel } from '@/constants/categories'
import { useRatesStore } from '@/stores/rates'
import { useSettingsStore } from '@/stores/settings'
import { convertAmount } from '@/services/conversion'
import { validateExpenseInput } from '@/services/expenses'
import { formatMoney, normalizeRate, parseAmount } from '@/services/money'
import { formatTimestamp, toLocalDateTime } from '@/services/dates'
import AppIcon from '@/components/ui/AppIcon.vue'
import CurrencySelect from '@/components/ui/CurrencySelect.vue'
import RateBadge from '@/components/ui/RateBadge.vue'
import SegmentedControl from '@/components/ui/SegmentedControl.vue'
import type { ScanResult } from '@/services/receiptScanner'
import ReceiptCapture from './ReceiptCapture.vue'

const props = defineProps<{
  trip: Trip
  existing: Expense | null
  draft: ExpenseDraft | null
  /** Most recent expense of this trip, used for sensible defaults. */
  lastExpense: Expense | null
  busy?: boolean
}>()
const emit = defineEmits<{
  submit: [
    input: ExpenseInput,
    saveCustom: { from: CurrencyCode; to: CurrencyCode; rate: number } | null,
    /** undefined = unchanged, Blob = store this photo, null = remove the stored photo. */
    receipt: Blob | null | undefined,
  ]
  cancel: []
  delete: []
}>()

const rates = useRatesStore()
const settings = useSettingsStore()
const ex = props.existing

// The currency all amounts of this trip are converted into. Fixed per expense once saved.
const target = ex?.convertedCurrency ?? props.trip.currency

const amountText = ref(props.draft?.amount != null ? String(props.draft.amount) : ex ? String(ex.amount) : '')
const currency = ref<CurrencyCode>(
  props.draft?.currency ?? ex?.currency ?? props.lastExpense?.currency ?? props.trip.localCurrency ?? props.trip.currency,
)
const description = ref(ex?.description ?? props.draft?.description ?? '')
const category = ref<ExpenseCategory>(ex?.category ?? props.draft?.category ?? 'food')
const dateTime = ref(ex?.dateTime ?? toLocalDateTime())
const paymentMethod = ref<PaymentMethod>(ex?.paymentMethod ?? props.draft?.paymentMethod ?? props.lastExpense?.paymentMethod ?? 'cash')
const notes = ref(ex?.notes ?? '')
const showNotes = ref(!!ex?.notes)
const receipt = ref<Blob | null | undefined>(undefined)

// --- Exchange rate state -------------------------------------------------
const rateChoice = ref<RateChoice>(
  props.draft?.rateChoice ?? (ex && ex.rateSource !== 'same' ? (ex.rateSource as RateChoice) : settings.settings.preferredRateSource),
)
/** When true the user enters "1 target = x currency" (handy when the rate is tiny, e.g. ETB→USD). */
const inverted = ref(false)
const rateText = ref('')
const rateSource = ref<RateSource>(ex?.rateSource ?? 'online')
const rateAsOf = ref<string | null>(ex?.rateAsOf ?? null)
const rateManual = ref(false)
const rateMissing = ref(false)
const saveAsCustom = ref(false)
const submitted = ref(false)

const needsConversion = computed(() => currency.value !== target)
const fromLabel = computed(() => (inverted.value ? target : currency.value))
const toLabel = computed(() => (inverted.value ? currency.value : target))

const effectiveRate = computed<number | null>(() => {
  if (!needsConversion.value) return 1
  const v = parseAmount(rateText.value)
  if (v === null || v <= 0) return null
  return normalizeRate(inverted.value ? 1 / v : v)
})

const amount = computed(() => parseAmount(amountText.value))
const converted = computed(() =>
  amount.value !== null && effectiveRate.value !== null ? convertAmount(amount.value, effectiveRate.value, target) : null,
)

function setRateText(rate: number) {
  inverted.value = rate < 0.1
  rateText.value = String(normalizeRate(inverted.value ? 1 / rate : rate))
}

/**
 * Pull the current rate for the chosen source. Only ever runs on explicit user action or for new expenses.
 * With `allowFallback`, a missing rate falls back to the other source (e.g. custom preferred,
 * but no custom rate saved for USD yet) instead of leaving the field empty.
 */
function applyCurrentRate(allowFallback = false) {
  rateManual.value = false
  saveAsCustom.value = false
  let r = rates.getRate(currency.value, target, rateChoice.value)
  if (!r && allowFallback) {
    const other: RateChoice = rateChoice.value === 'online' ? 'custom' : 'online'
    r = rates.getRate(currency.value, target, other)
    if (r) rateChoice.value = other
  }
  if (r) {
    setRateText(r.rate)
    rateSource.value = r.source
    rateAsOf.value = r.asOf
    rateMissing.value = false
  } else {
    rateText.value = ''
    rateSource.value = 'custom'
    rateAsOf.value = null
    rateMissing.value = true
  }
}

if (ex) {
  // Editing: show the stored rate exactly as it was captured.
  if (ex.rateSource !== 'same') {
    if (ex.rate > 0) setRateText(ex.rate)
    else rateMissing.value = true
  }
} else {
  applyCurrentRate(true)
}

watch(currency, () => applyCurrentRate(true))
watch(rateChoice, () => applyCurrentRate(false))

function onRateInput() {
  rateManual.value = true
  rateMissing.value = false
  rateSource.value = 'custom'
  rateAsOf.value = new Date().toISOString()
}

function flipDirection() {
  const v = parseAmount(rateText.value)
  inverted.value = !inverted.value
  if (v && v > 0) rateText.value = String(normalizeRate(1 / v))
}

// --- Offline: wait for the live online rate ---------------------------------
/**
 * The online rate on screen was not downloaded in this session (offline, or Wi-Fi without
 * internet), so it may be old, or there is none at all.
 */
const onlyStoredOnlineRate = computed(
  () => needsConversion.value && rateChoice.value === 'online' && !rateManual.value && rates.onlineStatus !== 'live',
)
/** New expenses wait for the live rate by default; an edited one keeps what it had. */
const waitForLiveRate = ref(ex ? !!ex.ratePending : true)
const pending = computed(() => onlyStoredOnlineRate.value && (waitForLiveRate.value || rateMissing.value))

// Online but this session has no fresh rate yet: fetch it now, so the expense gets the live
// rate directly. Only if that fails (no real internet) does it wait as "pending".
if (!ex && navigator.onLine && rates.onlineStatus !== 'live') {
  void rates.refresh().then((ok) => {
    if (ok && !rateManual.value && rateChoice.value === 'online') applyCurrentRate(false)
  })
}

const rateHint = computed(() => {
  if (!needsConversion.value) return null
  if (pending.value && rates.refreshing) return 'Checking for the live online rate…'
  if (pending.value) {
    return rateMissing.value
      ? 'No online rate on this device yet. The expense is saved now and converted automatically when you are back online.'
      : `Using the last saved online rate (${rateAsOf.value ? formatTimestamp(rateAsOf.value) : 'earlier'}) for now. It switches to the live online rate when you are back online.`
  }
  if (rateMissing.value) {
    return rateChoice.value === 'custom'
      ? `No custom rate saved for ${currency.value} → ${target}. Enter the rate you got.`
      : `No online rate available. Enter a rate manually or switch to a custom rate.`
  }
  if (rateManual.value) return 'Manually entered rate.'
  if (ex && rateAsOf.value && rateSource.value === ex.rateSource) return `Saved rate from ${formatTimestamp(rateAsOf.value)}. It won't change when rates are updated.`
  if (rateAsOf.value) return `${rateSource.value === 'online' ? 'Published' : 'Saved'} ${formatTimestamp(rateAsOf.value)}`
  return null
})

const input = computed<ExpenseInput>(() => ({
  tripId: ex?.tripId ?? props.trip.id,
  description: description.value.trim() || categoryLabel(category.value),
  amount: amount.value ?? 0,
  currency: currency.value,
  category: category.value,
  dateTime: dateTime.value,
  paymentMethod: paymentMethod.value,
  rate: effectiveRate.value ?? 0,
  rateSource: !needsConversion.value ? 'same' : pending.value ? 'online' : rateSource.value,
  rateAsOf: needsConversion.value ? rateAsOf.value : null,
  convertedCurrency: target,
  notes: notes.value,
  ratePending: pending.value,
  hasReceipt: receipt.value instanceof Blob || (receipt.value === undefined && !!ex?.hasReceipt),
  isSample: ex?.isSample ?? props.trip.isSample,
}))

function applyScan(r: ScanResult) {
  if (r.currency && r.currency !== currency.value) currency.value = r.currency
  if (r.amount !== null) amountText.value = String(r.amount)
  if (!description.value.trim() && r.merchant) description.value = r.merchant.slice(0, 120)
}

const errors = computed(() => validateExpenseInput(input.value).errors)

function submit() {
  submitted.value = true
  if (Object.keys(errors.value).length) return
  const v = parseAmount(rateText.value)
  const custom =
    needsConversion.value && rateManual.value && saveAsCustom.value && v
      ? inverted.value
        ? { from: target, to: currency.value, rate: v }
        : { from: currency.value, to: target, rate: v }
      : null
  emit('submit', input.value, custom, receipt.value)
}
</script>

<template>
  <form class="space-y-5" novalidate @submit.prevent="submit">
    <!-- Receipt: photo + on-device reading of the total -->
    <ReceiptCapture
      v-model="receipt"
      :expense-id="ex?.id ?? null"
      :has-stored="!!ex?.hasReceipt"
      @scanned="applyScan"
      @pick="(a) => (amountText = String(a))"
    />

    <!-- Amount -->
    <div>
      <label for="exp-amount" class="label">Amount</label>
      <div class="grid grid-cols-[minmax(0,1fr)_6.5rem] gap-2 min-[380px]:grid-cols-[minmax(0,1fr)_7.5rem]">
        <input
          id="exp-amount"
          v-model="amountText"
          class="input num h-14 text-2xl font-semibold"
          inputmode="decimal"
          placeholder="0.00"
          autocomplete="off"
          autofocus
        />
        <CurrencySelect v-model="currency" compact label="Expense currency" class="[&_select]:h-14" />
      </div>
      <p v-if="submitted && errors.amount" class="field-error">{{ errors.amount }}</p>
    </div>

    <!-- Conversion -->
    <div v-if="needsConversion" class="rounded-xl border border-line bg-midnight/60 p-3.5">
      <div class="flex flex-wrap items-center justify-between gap-2">
        <span class="text-xs font-medium text-muted">Convert to {{ target }}</span>
        <SegmentedControl
          v-model="rateChoice"
          size="sm"
          label="Rate source"
          :options="[
            { value: 'online', label: 'Online' },
            { value: 'custom', label: 'Custom' },
          ]"
        />
      </div>
      <div class="mt-3 flex items-center gap-2">
        <span class="num shrink-0 text-sm text-muted">1 {{ fromLabel }} =</span>
        <input
          v-model="rateText"
          class="input num h-10 min-w-0 flex-1"
          inputmode="decimal"
          aria-label="Exchange rate"
          placeholder="Rate"
          @input="onRateInput"
        />
        <span class="num shrink-0 text-sm text-muted">{{ toLabel }}</span>
        <button type="button" class="icon-btn" title="Flip rate direction" aria-label="Flip rate direction" @click="flipDirection">
          <AppIcon name="swap" :size="16" />
        </button>
      </div>
      <div class="mt-2 flex flex-wrap items-center gap-2 text-xs text-muted">
        <span v-if="pending" class="inline-flex items-center gap-1 rounded-md bg-warn/10 px-1.5 py-0.5 font-medium text-warn">
          <AppIcon name="clock" :size="12" /> Waiting for online rate
        </span>
        <RateBadge v-else-if="!rateMissing" :kind="rateSource" />
        <span :class="{ 'text-warn': rateMissing && !pending }">{{ rateHint }}</span>
        <button v-if="ex || rateManual" type="button" class="font-medium text-electric hover:text-cloud" @click="applyCurrentRate(false)">
          Use current {{ rateChoice }} rate
        </button>
      </div>
      <label v-if="onlyStoredOnlineRate && !rateMissing" class="mt-2 flex items-center gap-2 text-xs text-muted">
        <input v-model="waitForLiveRate" type="checkbox" class="size-4 accent-lime" />
        Update to the live online rate when I'm back online
      </label>
      <label v-if="rateManual && effectiveRate" class="mt-2 flex items-center gap-2 text-xs text-muted">
        <input v-model="saveAsCustom" type="checkbox" class="size-4 accent-lime" />
        Save as my custom rate for {{ fromLabel }} → {{ toLabel }}
      </label>
      <p v-if="submitted && errors.rate" class="field-error">{{ errors.rate }}</p>
      <div class="mt-3 flex items-baseline justify-between border-t border-line pt-3">
        <span class="text-xs text-muted">{{ pending ? 'Recorded for now as' : 'Recorded as' }}</span>
        <span v-if="converted !== null" class="num text-lg font-semibold">{{ pending ? '≈ ' : '' }}{{ formatMoney(converted, target) }}</span>
        <span v-else-if="pending && rateMissing && amount" class="text-sm font-medium text-warn">Converted when online</span>
        <span v-else class="num text-lg font-semibold">—</span>
      </div>
    </div>

    <!-- Description -->
    <div>
      <label for="exp-desc" class="label">Description</label>
      <input
        id="exp-desc"
        v-model="description"
        class="input"
        :placeholder="categoryLabel(category)"
        autocomplete="off"
        maxlength="120"
      />
    </div>

    <!-- Category -->
    <fieldset>
      <legend class="label">Category</legend>
      <div class="grid grid-cols-2 gap-2 sm:grid-cols-4">
        <button
          v-for="c in CATEGORIES"
          :key="c.id"
          type="button"
          class="chip h-auto min-h-9 justify-center py-1.5 text-center leading-tight"
          :class="{ 'chip-active': category === c.id }"
          :aria-pressed="category === c.id"
          @click="category = c.id"
        >
          {{ c.label }}
        </button>
      </div>
    </fieldset>

    <div class="grid gap-4 sm:grid-cols-2">
      <div>
        <label for="exp-date" class="label">Date and time</label>
        <input id="exp-date" v-model="dateTime" type="datetime-local" class="input" />
        <p v-if="submitted && errors.dateTime" class="field-error">{{ errors.dateTime }}</p>
      </div>
      <fieldset>
        <legend class="label">Payment method</legend>
        <div class="grid grid-cols-4 gap-1.5 sm:grid-cols-2">
          <button
            v-for="p in PAYMENT_METHODS"
            :key="p.id"
            type="button"
            class="chip justify-center px-1.5"
            :class="{ 'chip-active': paymentMethod === p.id }"
            :aria-pressed="paymentMethod === p.id"
            @click="paymentMethod = p.id"
          >
            {{ p.id === 'bank_transfer' ? 'Transfer' : p.label }}
          </button>
        </div>
      </fieldset>
    </div>

    <div>
      <button v-if="!showNotes" type="button" class="text-xs font-medium text-electric hover:text-cloud" @click="showNotes = true">
        + Add a note
      </button>
      <template v-else>
        <label for="exp-notes" class="label">Notes (optional)</label>
        <textarea id="exp-notes" v-model="notes" rows="2" class="input h-auto py-2" maxlength="500" />
      </template>
    </div>

    <div class="flex flex-col-reverse gap-2 border-t border-line pt-4 sm:flex-row sm:items-center">
      <button v-if="ex" type="button" class="btn btn-danger sm:mr-auto" @click="emit('delete')">
        <AppIcon name="trash" :size="16" /> Delete
      </button>
      <button type="button" class="btn btn-secondary" @click="emit('cancel')">Cancel</button>
      <button type="submit" class="btn btn-primary sm:min-w-36" :disabled="busy">
        {{ ex ? 'Save changes' : 'Add expense' }}
      </button>
    </div>
  </form>
</template>
