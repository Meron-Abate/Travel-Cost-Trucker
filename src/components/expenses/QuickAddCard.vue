<script setup lang="ts">
import { computed, nextTick, onBeforeUnmount, onMounted, ref } from 'vue'
import { useRoute, useRouter } from 'vue-router'
import { useVoiceInput, voiceErrorMessage } from '@/composables/useVoiceInput'
import { useOnline } from '@/composables/useOnline'
import { normalizeSpoken } from '@/services/spokenEntry'
import { canRunVoiceModel, loadVoiceModel, VOICE_DOWNLOAD_LABEL, voiceDownloadPercent } from '@/services/voiceModel'
import { useTripsStore } from '@/stores/trips'
import { useExpensesStore } from '@/stores/expenses'
import { useUiStore } from '@/stores/ui'
import { useNewExpense } from '@/composables/useNewExpense'
import { parseQuickEntries, type QuickEntry } from '@/services/quickEntry'
import { categoryLabel } from '@/constants/categories'
import { convertAmount } from '@/services/conversion'
import { formatMoney } from '@/services/money'
import { toLocalDateTime } from '@/services/dates'
import type { CurrencyCode, ExpenseInput } from '@/types'
import AppIcon from '@/components/ui/AppIcon.vue'

/**
 * One line for travellers in a hurry: "mentos 20 aed", "taxi 35dh card, water 5".
 * Shows what it understood before saving; "Details" opens the full form pre-filled.
 */
const trips = useTripsStore()
const expenses = useExpensesStore()
const ui = useUiStore()
const recorder = useNewExpense()

const text = ref('')
const busy = ref(false)
const route = useRoute()
const router = useRouter()

/**
 * "/dashboard?add=taxi 35 aed" (from an agent's add_link) fills the line in; nothing is saved
 * until the traveller taps Add. The query is removed so a reload does not fill it again.
 */
onMounted(async () => {
  const add = route.query.add
  if (typeof add !== 'string' || !add.trim()) return
  const { add: _drop, ...rest } = route.query
  void router.replace({ query: rest })
  text.value = add.trim().slice(0, 300)
  await nextTick()
  document.getElementById('quick-add')?.focus()
})
const trip = computed(() => trips.currentTrip)
const defaultCurrency = computed<CurrencyCode>(
  () => expenses.current[0]?.currency ?? trip.value?.localCurrency ?? trip.value?.currency ?? 'USD',
)

const entries = computed(() => (text.value.trim() ? parseQuickEntries(text.value) : []))
const missingPrice = computed(() => entries.value.some((e) => e.amount === null))
const canSave = computed(() => entries.value.length > 0 && !missingPrice.value && !busy.value)

/** A currency said once applies to the whole line: "mentos 20 dirhams, taxi 35" → both AED. */
const lineCurrency = computed(() => entries.value.find((e) => e.currency)?.currency ?? null)

function currencyOf(e: QuickEntry): CurrencyCode {
  return e.currency ?? lineCurrency.value ?? defaultCurrency.value
}

function preview(e: QuickEntry): string | null {
  if (e.amount === null || !trip.value) return null
  const cur = currencyOf(e)
  if (cur === trip.value.currency) return null
  const r = recorder.rateFor(cur, trip.value.currency)
  return r.rate > 0 ? `≈ ${formatMoney(convertAmount(e.amount, r.rate, trip.value.currency), trip.value.currency)}` : 'converted when online'
}

function toInput(e: QuickEntry): ExpenseInput {
  const t = trip.value!
  const currency = currencyOf(e)
  const category = e.category ?? 'other'
  const description = e.description || categoryLabel(category)
  const plan = recorder.planFor(t, description)
  return {
    tripId: t.id,
    description,
    amount: e.amount ?? 0,
    currency,
    category,
    dateTime: toLocalDateTime(),
    paymentMethod: e.paymentMethod ?? expenses.current[0]?.paymentMethod ?? 'cash',
    ...recorder.rateFor(currency, t.currency),
    convertedCurrency: t.currency,
    notes: '',
    hasReceipt: false,
    planId: plan?.id,
    isSample: t.isSample,
  }
}

async function save() {
  stopCountdown()
  if (!canSave.value || !trip.value) return
  busy.value = true
  const t = trip.value
  try {
    const list = entries.value
    // Fix every item first: saving the first one changes the "last used" currency.
    const inputs = list.map(toInput)
    for (const input of inputs) {
      const before = recorder.snapshot()
      const saved = await expenses.addExpense(input)
      if (list.length === 1) ui.toast(`Added ${saved.description} · ${recorder.savedAmount(saved)}`)
      await recorder.afterSave(t, saved, before)
    }
    if (list.length > 1) ui.toast(`Added ${list.length} expenses`)
    text.value = ''
  } catch (err) {
    ui.toast(err instanceof Error ? err.message : 'Could not add the expense.', 'error')
  } finally {
    busy.value = false
  }
}

// --- Voice: say "mentos twenty dirhams", it fills the line and saves itself ---------

const AUTO_SAVE_SECONDS = 3
const online = useOnline()
const heard = ref('')
const countdown = ref(0)
let timer: ReturnType<typeof setInterval> | null = null

function stopCountdown() {
  if (timer) clearInterval(timer)
  timer = null
  countdown.value = 0
}

/** Saves on its own after a short pause, so a wrong guess can still be fixed or cancelled. */
function startCountdown() {
  stopCountdown()
  countdown.value = AUTO_SAVE_SECONDS
  timer = setInterval(() => {
    countdown.value--
    if (countdown.value <= 0) {
      stopCountdown()
      void save()
    }
  }, 1000)
}

const downloading = computed(() => voiceDownloadPercent.value !== null)
/** iPhone's built-in voice typing often works only once per app opening; the model works every time. */
const isIphone =
  /iPad|iPhone|iPod/.test(navigator.userAgent) || (navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1)
const ASKED_KEY = 'travel-ledger:voice-model-offered'
const IPHONE_PITCH =
  "iPhone's built-in voice typing often works only once each time the app is opened. The free on-device voice model works every time, even offline."

/** After the phone's recognizer fails, offer the on-device model instead. */
const suggestModel = ref(false)

const voice = useVoiceInput({
  onInterim: (t) => (heard.value = t),
  onFinal: (t) => {
    heard.value = ''
    text.value = normalizeSpoken(t)
    if (canSave.value) startCountdown()
    else if (!entries.value.length) ui.toast("Didn't catch that. Say what you bought and the price.", 'warn')
  },
  onError: (code) => {
    heard.value = ''
    if (voice.engine.value === 'browser' && ['network', 'service-not-allowed', 'start-failed', 'stuck', 'audio-capture', 'no-speech'].includes(code) && canRunVoiceModel) {
      suggestModel.value = true
      // On iPhone, offer the fix right away instead of only explaining.
      if (isIphone && online.value && ['stuck', 'audio-capture'].includes(code)) {
        void downloadModel(true, '')
        return
      }
    }
    ui.toast(voiceErrorMessage(code, online.value), 'warn')
  },
})

/** `iphoneNote` set (even empty): explain why iPhone needs the model. */
async function downloadModel(ask: boolean, iphoneNote?: string) {
  const iphone = iphoneNote !== undefined
  if (!online.value) {
    ui.toast('Connect to the internet once to download the voice model.', 'warn')
    return
  }
  if (
    ask &&
    !(await ui.confirm({
      title: iphone ? 'Voice on iPhone' : 'Download the voice model?',
      message: iphone
        ? `${IPHONE_PITCH} It is ${VOICE_DOWNLOAD_LABEL}, downloaded once; Wi-Fi recommended.${iphoneNote ? ` ${iphoneNote}` : ''}`
        : `A free speech model (Whisper) turns what you say into text on this phone. It is ${VOICE_DOWNLOAD_LABEL}, downloaded once; after that voice works without internet. Wi-Fi recommended.`,
      confirmLabel: 'Download',
      cancelLabel: iphone ? 'Not now' : 'Cancel',
    }))
  )
    return
  try {
    await loadVoiceModel()
    suggestModel.value = false
    ui.toast('Voice model ready. Tap the mic and speak.')
  } catch {
    ui.toast('Download failed. Check your connection and try again.', 'error')
  }
}

function toggleVoice() {
  if (voice.phase.value === 'listening') return voice.stop()
  if (voice.phase.value === 'thinking' || downloading.value) return
  stopCountdown()
  if (voice.engine.value === 'none') return void downloadModel(true)
  // iPhone: offer the model once before relying on the built-in voice typing.
  if (voice.engine.value === 'browser' && isIphone && canRunVoiceModel && online.value && !localStorage.getItem(ASKED_KEY)) {
    localStorage.setItem(ASKED_KEY, '1')
    void downloadModel(true, "Not now: tap the mic again to use the iPhone's voice typing.")
    return
  }
  text.value = ''
  heard.value = ''
  voice.start()
  // Warm the model up while the person is still talking.
  if (voice.engine.value === 'model') void loadVoiceModel().catch(() => {})
}

const listening = computed(() => voice.phase.value === 'listening')
const placeholder = computed(() =>
  listening.value
    ? 'Listening…'
    : voice.phase.value === 'thinking'
      ? 'Understanding…'
      : voice.supported
        ? 'Quick add: mentos 20 aed, or tap the mic'
        : 'Quick add: mentos 20 aed',
)

function saveNow() {
  stopCountdown()
  void save()
}

onBeforeUnmount(stopCountdown)

function details() {
  stopCountdown()
  const e = entries.value[0]
  ui.openNewExpense(
    e
      ? {
          amount: e.amount ?? undefined,
          currency: currencyOf(e),
          description: e.description || undefined,
          category: e.category ?? undefined,
          paymentMethod: e.paymentMethod ?? undefined,
        }
      : null,
  )
  text.value = ''
}
</script>

<template>
  <section v-if="trip" class="card p-3 sm:p-4" aria-label="Quick add expense">
    <form class="flex gap-2" @submit.prevent="save">
      <label for="quick-add" class="sr-only">Quick add: what you bought and the price</label>
      <input
        id="quick-add"
        v-model="text"
        class="input min-w-0 flex-1"
        :placeholder="placeholder"
        autocomplete="off"
        autocapitalize="off"
        enterkeyhint="done"
        @input="stopCountdown"
      />
      <button
        v-if="voice.supported"
        data-tour="voice"
        type="button"
        class="btn shrink-0 px-3"
        :class="listening ? 'btn-primary' : 'btn-secondary'"
        :style="listening ? { boxShadow: `0 0 0 ${2 + Math.round(voice.level.value * 8)}px rgb(190 242 100 / 0.35)` } : undefined"
        :aria-label="listening ? 'Stop listening' : 'Say it instead of typing'"
        :aria-pressed="listening"
        :disabled="voice.phase.value === 'thinking' || downloading"
        @click="toggleVoice"
      >
        <AppIcon :name="listening ? 'stop' : 'mic'" :class="{ 'animate-pulse': listening && voice.engine.value === 'browser' }" />
      </button>
      <button type="submit" class="btn btn-primary shrink-0 px-3" :disabled="!canSave" aria-label="Add">
        <AppIcon name="plus" />
        <span class="hidden min-[380px]:inline">{{ entries.length > 1 ? `Add ${entries.length}` : 'Add' }}</span>
      </button>
    </form>

    <div v-if="downloading" class="mt-2.5 rounded-lg bg-midnight/50 px-3 py-2 text-sm" aria-live="polite">
      <p class="flex justify-between text-xs"><span>Downloading the voice model…</span><span class="num">{{ voiceDownloadPercent }}%</span></p>
      <div class="mt-1.5 h-1.5 overflow-hidden rounded-full bg-line">
        <div class="h-full rounded-full bg-lime transition-all" :style="{ width: `${voiceDownloadPercent}%` }" />
      </div>
    </div>
    <p v-else-if="listening" class="mt-2.5 rounded-lg bg-midnight/50 px-3 py-2 text-sm" aria-live="polite">
      <span v-if="heard" class="font-medium">“{{ heard }}”</span>
      <span v-else class="text-muted">
        Say what you bought and the price, e.g. “mentos twenty dirhams, taxi thirty five by card”. It stops when you pause.
      </span>
    </p>
    <p v-else-if="voice.phase.value === 'thinking'" class="mt-2.5 animate-pulse rounded-lg bg-midnight/50 px-3 py-2 text-sm text-muted" aria-live="polite">
      Understanding what you said…
    </p>
    <p v-else-if="suggestModel" class="mt-2.5 flex items-center justify-between gap-2 rounded-lg bg-midnight/50 px-3 py-2 text-xs">
      <span class="text-muted">Voice not working? Use the free on-device model; it also works offline.</span>
      <button type="button" class="shrink-0 font-medium text-electric hover:text-cloud" @click="downloadModel(true)">Download</button>
    </p>

    <ul v-if="entries.length" class="mt-2.5 space-y-1.5">
      <li v-for="(e, i) in entries" :key="i" class="flex items-center gap-2 rounded-lg bg-midnight/50 px-3 py-2 text-sm">
        <div class="min-w-0 flex-1">
          <p class="truncate font-medium">{{ e.description || categoryLabel(e.category ?? 'other') }}</p>
          <p class="truncate text-xs text-muted">
            {{ categoryLabel(e.category ?? 'other') }}{{ e.paymentMethod ? ` · ${e.paymentMethod === 'card' ? 'Card' : e.paymentMethod === 'cash' ? 'Cash' : 'Transfer'}` : '' }}
          </p>
        </div>
        <div class="shrink-0 text-right">
          <p v-if="e.amount !== null" class="num font-semibold">{{ formatMoney(e.amount, currencyOf(e)) }}</p>
          <p v-else class="text-xs font-medium text-warn">Add a price</p>
          <p v-if="preview(e)" class="num text-xs text-muted">{{ preview(e) }}</p>
        </div>
      </li>
    </ul>
    <p v-if="countdown > 0" class="mt-2 flex items-center justify-between gap-2 text-xs" aria-live="polite">
      <span class="font-medium text-cloud">Saving in {{ countdown }}s…</span>
      <span class="flex shrink-0 gap-3">
        <button type="button" class="font-medium text-muted hover:text-cloud" @click="stopCountdown">Wait, let me fix it</button>
        <button type="button" class="font-medium text-electric hover:text-cloud" @click="saveNow">Save now</button>
      </span>
    </p>
    <p v-else-if="entries.length" class="mt-2 flex items-center justify-between gap-2 text-xs text-muted">
      <span>{{ missingPrice ? 'Type a price, e.g. “water 5”.' : 'Press Enter to save. Separate items with commas.' }}</span>
      <button type="button" class="shrink-0 font-medium text-electric hover:text-cloud" @click="details">More details</button>
    </p>
  </section>
</template>
