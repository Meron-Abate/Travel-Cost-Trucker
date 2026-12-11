<script setup lang="ts">
import { computed, onBeforeUnmount, ref, watch } from 'vue'
import { receiptRepo } from '@/db/repositories'
import { preparePhoto, readReceipt, type ScanProgress, type ScanResult } from '@/services/receiptScanner'
import { formatNumber } from '@/services/money'
import AppIcon from '@/components/ui/AppIcon.vue'

const props = defineProps<{
  /** Expense being edited, whose stored receipt is shown. */
  expenseId: string | null
  hasStored: boolean
}>()
/** undefined = unchanged, Blob = new photo to store, null = remove the stored photo. */
const photo = defineModel<Blob | null | undefined>({ default: undefined })
const emit = defineEmits<{ scanned: [result: ScanResult]; pick: [amount: number] }>()

const cameraInput = ref<HTMLInputElement | null>(null)
const libraryInput = ref<HTMLInputElement | null>(null)
const progress = ref<ScanProgress | null>(null)
const preparing = ref(false)
const result = ref<ScanResult | null>(null)
const error = ref<string | null>(null)
const previewUrl = ref<string | null>(null)
const viewing = ref(false)
const busy = computed(() => preparing.value || progress.value !== null)

function setPreview(blob: Blob | null) {
  if (previewUrl.value) URL.revokeObjectURL(previewUrl.value)
  previewUrl.value = blob ? URL.createObjectURL(blob) : null
}

// Show the receipt already stored with this expense.
if (props.expenseId && props.hasStored) {
  receiptRepo.get(props.expenseId).then((r) => {
    if (r && photo.value === undefined) setPreview(r.blob)
  })
}

watch(photo, (p) => {
  if (p === null) setPreview(null)
})

async function onFile(e: Event) {
  const input = e.target as HTMLInputElement
  const file = input.files?.[0]
  input.value = ''
  if (!file) return
  error.value = null
  result.value = null
  preparing.value = true
  let ocrImage: HTMLCanvasElement
  try {
    const prepared = await preparePhoto(file)
    photo.value = prepared.photo
    setPreview(prepared.photo)
    ocrImage = prepared.ocrImage
  } catch (err) {
    error.value = err instanceof Error ? err.message : 'Could not open this photo.'
    return
  } finally {
    preparing.value = false
  }
  try {
    progress.value = { phase: 'loading', progress: null }
    const r = await readReceipt(ocrImage, (p) => (progress.value = p))
    result.value = r
    emit('scanned', r)
  } catch (err) {
    error.value = err instanceof Error ? err.message : 'Could not read the receipt.'
  } finally {
    progress.value = null
  }
}

function remove() {
  photo.value = props.hasStored ? null : undefined
  setPreview(null)
  result.value = null
  error.value = null
}

const status = computed(() => {
  if (preparing.value) return 'Preparing photo…'
  if (!progress.value) return ''
  if (progress.value.phase === 'loading') return 'Starting the scanner…'
  return `Reading receipt… ${Math.round((progress.value.progress ?? 0) * 100)}%`
})

const otherAmounts = computed(() => (result.value ? result.value.candidates.filter((c) => c !== result.value!.amount).slice(0, 5) : []))

onBeforeUnmount(() => setPreview(null))
</script>

<template>
  <div class="rounded-xl border border-dashed border-line p-3">
    <input ref="cameraInput" type="file" accept="image/*" capture="environment" class="hidden" @change="onFile" />
    <input ref="libraryInput" type="file" accept="image/*" class="hidden" @change="onFile" />

    <!-- No photo yet -->
    <template v-if="!previewUrl && !busy">
      <div class="grid grid-cols-2 gap-2">
        <button type="button" class="btn btn-secondary h-12" @click="cameraInput?.click()">
          <AppIcon name="camera" :size="18" /> Scan receipt
        </button>
        <button type="button" class="btn btn-secondary h-12" @click="libraryInput?.click()">
          <AppIcon name="image" :size="18" /> From photos
        </button>
      </div>
      <p class="mt-2 text-center text-xs text-muted">Reads the total on your phone. No internet needed.</p>
    </template>

    <!-- Photo attached -->
    <div v-else class="flex gap-3">
      <button
        type="button"
        class="relative size-16 shrink-0 overflow-hidden rounded-lg border border-line bg-midnight"
        :disabled="!previewUrl"
        aria-label="View receipt photo"
        @click="viewing = true"
      >
        <img v-if="previewUrl" :src="previewUrl" alt="" class="size-full object-cover" />
        <AppIcon v-else name="receipt" class="m-auto text-muted" />
      </button>

      <div class="min-w-0 flex-1 text-sm">
        <template v-if="busy">
          <p class="font-medium">{{ status }}</p>
          <div class="mt-2 h-1.5 overflow-hidden rounded-full bg-midnight">
            <div
              class="h-full rounded-full bg-electric transition-[width]"
              :class="{ 'w-1/4 animate-pulse': !progress || progress.phase !== 'reading' }"
              :style="progress?.phase === 'reading' ? { width: `${Math.max(5, (progress.progress ?? 0) * 100)}%` } : undefined"
            />
          </div>
        </template>

        <template v-else-if="result && result.amount !== null">
          <p class="font-medium">
            Found <span class="num text-lime">{{ formatNumber(result.amount, 2) }}</span>{{ result.currency ? ` ${result.currency}` : '' }}
          </p>
          <p class="mt-0.5 text-xs text-muted">
            <template v-if="result.confidence === 'high'">From “{{ result.sourceLine }}”. Check it matches the receipt.</template>
            <template v-else>Couldn’t find a total, amount or payment line. This is the largest amount, so please check it or tap another.</template>
          </p>
          <div v-if="otherAmounts.length" class="mt-2 flex flex-wrap items-center gap-1.5">
            <span class="text-xs text-muted">Other:</span>
            <button
              v-for="a in otherAmounts"
              :key="a"
              type="button"
              class="chip num h-8 px-2.5"
              @click="emit('pick', a)"
            >
              {{ formatNumber(a, 2) }}
            </button>
          </div>
        </template>

        <template v-else>
          <p class="font-medium">Receipt attached</p>
          <p v-if="result" class="mt-0.5 text-xs text-warn">No amount could be read. Enter it above.</p>
        </template>

        <p v-if="error" class="mt-1 text-xs text-warn">{{ error }}</p>

        <div v-if="!busy" class="mt-2 flex gap-3 text-xs font-medium">
          <button type="button" class="text-electric hover:text-cloud" @click="cameraInput?.click()">Retake</button>
          <button type="button" class="text-electric hover:text-cloud" @click="libraryInput?.click()">Choose another</button>
          <button type="button" class="text-danger" @click="remove">Remove</button>
        </div>
      </div>
    </div>

    <p v-if="error && !previewUrl" class="mt-2 text-xs text-warn">{{ error }}</p>

    <!-- Full-screen viewer -->
    <Teleport to="body">
      <div
        v-if="viewing && previewUrl"
        class="fixed inset-0 z-[60] flex items-center justify-center bg-black/90 p-3"
        role="dialog"
        aria-modal="true"
        aria-label="Receipt photo"
        @click="viewing = false"
      >
        <img :src="previewUrl" alt="Receipt" class="max-h-full max-w-full rounded-lg object-contain" />
        <button
          type="button"
          class="icon-btn absolute top-[max(0.75rem,env(safe-area-inset-top))] right-3 size-11 bg-black/50 text-white"
          aria-label="Close"
          @click.stop="viewing = false"
        >
          <AppIcon name="close" />
        </button>
      </div>
    </Teleport>
  </div>
</template>
