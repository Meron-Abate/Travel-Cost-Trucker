/** Shared between the app and the voice worker. */

/** transformers.js browser build (self-contained), pinned so the cached copy never changes. */
export const VOICE_LIBRARY = 'https://cdn.jsdelivr.net/npm/@huggingface/transformers@4.3.2/dist/transformers.min.js'
/** Whisper tiny, English only: ~41 MB quantized, good with short phrases and numbers. */
export const VOICE_MODEL = 'onnx-community/whisper-tiny.en'

export type VoiceRequest = { id: number; type: 'load' } | { id: number; type: 'transcribe'; audio: Float32Array }
export type VoiceResponse =
  | { id: number; type: 'progress'; percent: number }
  | { id: number; type: 'loaded' }
  | { id: number; type: 'text'; text: string }
  | { id: number; type: 'error'; message: string }
