import { ref } from 'vue'
import { VOICE_LIBRARY, VOICE_MODEL, type VoiceRequest, type VoiceResponse } from './voiceShared'

/**
 * The free on-device voice model (Whisper tiny, English). Downloaded once (~41 MB model plus
 * the ~14–28 MB WebAssembly runtime), then speech is turned into text on the phone, offline.
 */

const READY_KEY = 'travel-ledger:voice-model'
const MODEL_CACHE = 'transformers-cache'
const RUNTIME_CACHE = 'voice-runtime'
export const VOICE_DOWNLOAD_LABEL = 'about 60 MB'

/** Whether this browser can run the model at all. */
export const canRunVoiceModel =
  typeof window !== 'undefined' &&
  typeof WebAssembly === 'object' &&
  typeof Worker === 'function' &&
  !!navigator.mediaDevices?.getUserMedia &&
  'caches' in window

/** True once the model has been downloaded and loaded successfully on this device. */
export const voiceModelReady = ref(typeof localStorage !== 'undefined' && localStorage.getItem(READY_KEY) === VOICE_MODEL)
/** 0–100 while downloading, null otherwise. */
export const voiceDownloadPercent = ref<number | null>(null)

let worker: Worker | null = null
let seq = 0
const waiting = new Map<number, { resolve: (r: VoiceResponse) => void; onProgress?: (p: number) => void }>()

function getWorker(): Worker {
  if (worker) return worker
  worker = new Worker(new URL('../workers/voiceWorker.ts', import.meta.url), { type: 'module' })
  worker.onmessage = (e: MessageEvent<VoiceResponse>) => {
    const msg = e.data
    const w = waiting.get(msg.id)
    if (!w) return
    if (msg.type === 'progress') return w.onProgress?.(msg.percent)
    waiting.delete(msg.id)
    w.resolve(msg)
  }
  worker.onerror = () => {
    for (const w of waiting.values()) w.resolve({ id: -1, type: 'error', message: 'Voice worker stopped' })
    waiting.clear()
    worker = null
  }
  return worker
}

function ask(req: Omit<VoiceRequest, 'id'>, onProgress?: (p: number) => void, transfer: Transferable[] = []) {
  const id = ++seq
  return new Promise<VoiceResponse>((resolve) => {
    waiting.set(id, { resolve, onProgress })
    getWorker().postMessage({ ...req, id }, transfer)
  })
}

/** Downloads (first time) and loads the model. Safe to call again: it is cached afterwards. */
export async function loadVoiceModel(): Promise<void> {
  voiceDownloadPercent.value = voiceModelReady.value ? null : 0
  try {
    const res = await ask({ type: 'load' }, (p) => {
      if (!voiceModelReady.value) voiceDownloadPercent.value = p
    })
    if (res.type === 'error') throw new Error(res.message)
    localStorage.setItem(READY_KEY, VOICE_MODEL)
    voiceModelReady.value = true
  } finally {
    voiceDownloadPercent.value = null
  }
}

/** 16 kHz mono samples → text. */
export async function transcribe(audio: Float32Array): Promise<string> {
  const res = await ask({ type: 'transcribe', audio } as Omit<VoiceRequest, 'id'>, undefined, [audio.buffer])
  if (res.type === 'error') throw new Error(res.message)
  if (res.type !== 'text') return ''
  // Whisper's usual guesses for silence or noise.
  return /^[\s.,!?]*$|^\(.*\)$|^\[.*\]$|^(thank you|thanks for watching|you)\.?$/i.test(res.text) ? '' : res.text
}

/** Checks the files are really still cached (browsers can clear storage). */
export async function isVoiceOfflineReady(): Promise<boolean> {
  if (!voiceModelReady.value || !('caches' in window)) return false
  const has = async (cache: string, part: string) =>
    (await caches.has(cache)) && (await (await caches.open(cache)).keys()).some((r) => r.url.includes(part))
  const [encoder, decoder] = await Promise.all([has(MODEL_CACHE, 'encoder_model_quantized'), has(MODEL_CACHE, 'decoder_model_merged_quantized')])
  if (!encoder || !decoder) {
    localStorage.removeItem(READY_KEY)
    voiceModelReady.value = false
    return false
  }
  // The library itself is cached by the service worker (only exists in the installed/production app).
  return !navigator.serviceWorker?.controller || has(RUNTIME_CACHE, VOICE_LIBRARY.split('/npm/')[1]!.split('/')[0]!)
}

/** Frees the space; voice falls back to the browser's recognizer. */
export async function removeVoiceModel(): Promise<void> {
  worker?.terminate()
  worker = null
  localStorage.removeItem(READY_KEY)
  voiceModelReady.value = false
  if ('caches' in window) {
    const cache = await caches.open(MODEL_CACHE)
    for (const req of await cache.keys()) if (req.url.includes(VOICE_MODEL)) await cache.delete(req)
    await caches.delete(RUNTIME_CACHE)
  }
}
