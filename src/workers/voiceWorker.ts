/// <reference lib="webworker" />
/**
 * On-device speech to text: Whisper tiny (English) running in WebAssembly through
 * transformers.js. Runs in this worker so the screen never freezes.
 *
 * The library is the self-contained browser build, pinned to one version on jsDelivr;
 * the service worker caches it ("voice-runtime") and transformers.js caches the model
 * ("transformers-cache"), so after one download it works with no internet.
 */

import { VOICE_LIBRARY, VOICE_MODEL, type VoiceRequest, type VoiceResponse } from '@/services/voiceShared'

type Transcriber = (audio: Float32Array, options?: Record<string, unknown>) => Promise<{ text: string } | { text: string }[]>

let transcriber: Promise<Transcriber> | null = null

function post(msg: VoiceResponse) {
  ;(self as unknown as DedicatedWorkerGlobalScope).postMessage(msg)
}

function load(id: number): Promise<Transcriber> {
  transcriber ??= (async () => {
    const lib = await import(/* @vite-ignore */ VOICE_LIBRARY)
    lib.env.allowLocalModels = false
    lib.env.useBrowserCache = true
    let last = -1
    const asr = await lib.pipeline('automatic-speech-recognition', VOICE_MODEL, {
      dtype: 'q8',
      device: 'wasm',
      progress_callback: (p: { status: string; progress?: number }) => {
        if (p.status !== 'progress_total' || p.progress === undefined) return
        const percent = Math.floor(p.progress)
        if (percent !== last) post({ id, type: 'progress', percent: (last = percent) })
      },
    })
    return asr as Transcriber
  })()
  // A failed download can be retried.
  transcriber.catch(() => (transcriber = null))
  return transcriber
}

self.onmessage = async (e: MessageEvent<VoiceRequest>) => {
  const msg = e.data
  try {
    const asr = await load(msg.id)
    if (msg.type === 'load') return post({ id: msg.id, type: 'loaded' })
    const out = await asr(msg.audio)
    const text = (Array.isArray(out) ? out.map((o) => o.text).join(' ') : out.text).trim()
    post({ id: msg.id, type: 'text', text })
  } catch (err) {
    post({ id: msg.id, type: 'error', message: err instanceof Error ? err.message : String(err) })
  }
}
