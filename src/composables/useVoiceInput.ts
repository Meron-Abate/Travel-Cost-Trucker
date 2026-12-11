import { computed, onBeforeUnmount, ref } from 'vue'
import { recordPhrase, type Recording } from '@/services/audioCapture'
import { canRunVoiceModel, transcribe, voiceModelReady } from '@/services/voiceModel'

/**
 * Speech to text with two engines:
 *  - "model": the free on-device Whisper model (once downloaded). Works offline, in any modern
 *    browser, the same on every phone. The app records and stops itself when you pause.
 *  - "browser": the phone's built-in recognizer (Web Speech API). No download, but Chrome on
 *    Android needs internet and Safari on iPhone can keep listening without finishing a phrase,
 *    so we stop it ourselves after a pause and use whatever was heard.
 */

export type VoicePhase = 'idle' | 'listening' | 'thinking'
export type VoiceEngine = 'model' | 'browser' | 'none'

interface RecognitionResult {
  isFinal: boolean
  0: { transcript: string }
}
interface Recognition {
  lang: string
  interimResults: boolean
  continuous: boolean
  maxAlternatives: number
  start(): void
  stop(): void
  abort(): void
  onresult: ((e: { results: ArrayLike<RecognitionResult> }) => void) | null
  onerror: ((e: { error: string }) => void) | null
  onend: (() => void) | null
}
type RecognitionCtor = new () => Recognition

function recognizerClass(): RecognitionCtor | null {
  if (typeof window === 'undefined') return null
  const w = window as unknown as { SpeechRecognition?: RecognitionCtor; webkitSpeechRecognition?: RecognitionCtor }
  return w.SpeechRecognition ?? w.webkitSpeechRecognition ?? null
}

/** The parser understands English words, so use the phone's English variant or US English. */
function language(): string {
  const lang = typeof navigator === 'undefined' ? '' : navigator.language
  return /^en\b/i.test(lang) ? lang : 'en-US'
}

export function voiceErrorMessage(code: string, online: boolean): string {
  switch (code) {
    case 'not-allowed':
    case 'NotAllowedError':
      return 'Microphone is blocked. Allow it for this site in your browser settings, or type instead.'
    case 'service-not-allowed':
    case 'network':
      return online
        ? "The phone's voice service didn't answer. Download the on-device voice model in Settings → Offline, or type instead."
        : "The phone's voice service needs internet. Download the on-device voice model in Settings → Offline (while online) to speak offline."
    case 'audio-capture':
      return 'The microphone is still busy from the last time. Wait a second and tap the mic again, or download the on-device voice model in Settings → Offline.'
    case 'NotFoundError':
      return 'No microphone found.'
    case 'no-speech':
      return "Didn't hear anything. Tap the mic and say e.g. “water 5 dirhams”."
    case 'stuck':
      return "The phone's voice typing stopped responding (this happens on iPhone after the first use). Reload the app, or download the on-device voice model in Settings → Offline: it doesn't have this problem."
    case 'SilentMicError':
      return 'The microphone gave no sound. Close other apps using the mic (calls, recorders), then try again.'
    case 'model-failed':
      return 'The voice model could not run. Try again, or type instead.'
    default:
      return 'Voice input stopped. Try again, or type instead.'
  }
}

/** A pause this long after speech ends the phrase (browser engine). */
const PAUSE_MS = 1400
const MAX_MS = 15000
/** Give up when the recognizer reports nothing at all for this long. */
const NO_RESULT_MS = 7000

export function useVoiceInput(handlers: {
  /** Live text while speaking (browser engine only). */
  onInterim?: (text: string) => void
  /** Everything said, once the phrase is finished. */
  onFinal: (text: string) => void
  onError?: (code: string) => void
}) {
  const Ctor = recognizerClass()
  const phase = ref<VoicePhase>('idle')
  /** Microphone loudness 0..1 (model engine), for the animation. */
  const level = ref(0)
  const engine = computed<VoiceEngine>(() => (voiceModelReady.value ? 'model' : Ctor ? 'browser' : 'none'))
  /** Something can listen now, or the model can be downloaded to make it possible. */
  const supported = !!Ctor || canRunVoiceModel

  let recording: Recording | null = null
  let finishBrowser: ((keep: boolean) => void) | null = null

  // --- Model engine -------------------------------------------------------------

  function startModel() {
    try {
      recording = recordPhrase({ onLevel: (l) => (level.value = l) })
    } catch {
      handlers.onError?.('audio-capture')
      return
    }
    phase.value = 'listening'
    const current = recording
    current.done
      .then(async (audio) => {
        if (recording !== current) return
        recording = null
        level.value = 0
        if (!audio) {
          phase.value = 'idle'
          return handlers.onError?.('no-speech')
        }
        phase.value = 'thinking'
        try {
          const text = await transcribe(audio)
          phase.value = 'idle'
          if (text) handlers.onFinal(text)
          else handlers.onError?.('no-speech')
        } catch {
          phase.value = 'idle'
          handlers.onError?.('model-failed')
        }
      })
      .catch((err: unknown) => {
        recording = null
        phase.value = 'idle'
        level.value = 0
        handlers.onError?.((err as { name?: string } | null)?.name ?? 'audio-capture')
      })
  }

  // --- Browser engine -----------------------------------------------------------

  /** One recognizer reused between phrases; iPhone can ignore a second, new one. */
  let shared: Recognition | null = null
  /** The recognizer hasn't reported its end yet (still holding the microphone). */
  let running = false
  /** A phrase was recognized before in this session: a later silent one means it got stuck. */
  let workedBefore = false
  /** Pending automatic restart after "microphone busy". */
  let retryTimer: ReturnType<typeof setTimeout> | undefined

  function startBrowser(retry = true) {
    if (!Ctor) return
    if (!shared || running) {
      // The last one never reported its end: drop it and start clean.
      try {
        shared?.abort()
      } catch {
        /* already stopped */
      }
      shared = new Ctor()
    }
    const r = shared
    r.lang = language()
    r.interimResults = true
    r.continuous = false
    r.maxAlternatives = 1

    let heard = ''
    let errored = false
    let ended = false
    let gotResult = false
    let pauseTimer: ReturnType<typeof setTimeout> | undefined
    let endTimer: ReturnType<typeof setTimeout> | undefined
    const maxTimer = setTimeout(() => finish(true), MAX_MS)
    // Nothing at all after a while: stop instead of sitting on "Listening…".
    const quietTimer = setTimeout(() => {
      if (!gotResult) finish(true, true)
    }, NO_RESULT_MS)

    const finish = (keep: boolean, silent = false) => {
      if (ended) return
      ended = true
      clearTimeout(pauseTimer)
      clearTimeout(endTimer)
      clearTimeout(maxTimer)
      clearTimeout(quietTimer)
      // A gentle stop lets the phone release the microphone properly before the next phrase.
      try {
        r.stop()
      } catch {
        /* already stopped */
      }
      finishBrowser = null
      phase.value = 'idle'
      const text = heard.trim()
      if (keep && text) {
        workedBefore = true
        handlers.onFinal(text)
      } else if (keep && !errored) handlers.onError?.(silent && workedBefore ? 'stuck' : 'no-speech')
    }
    finishBrowser = finish

    r.onresult = (e) => {
      if (ended) return
      gotResult = true
      // Rebuild from every result, final or not: Safari often never marks a result final.
      heard = Array.from(e.results, (x) => x[0].transcript).join(' ').replace(/\s+/g, ' ')
      handlers.onInterim?.(heard.trim())
      clearTimeout(pauseTimer)
      pauseTimer = setTimeout(() => finish(true), PAUSE_MS)
    }
    r.onerror = (e) => {
      if (ended || e.error === 'aborted') return
      // "no-speech" after some words still counts as a phrase.
      if (e.error === 'no-speech' && heard.trim()) return finish(true)
      if (e.error === 'no-speech') return finish(true, true)
      errored = true
      // iPhone: the last session still holds the microphone. Start over once with a fresh recognizer.
      if (e.error === 'audio-capture' && retry && !gotResult) {
        ended = true
        clearTimeout(maxTimer)
        clearTimeout(quietTimer)
        try {
          r.abort()
        } catch {
          /* already stopped */
        }
        shared = null
        running = false
        finishBrowser = null
        retryTimer = setTimeout(() => {
          retryTimer = undefined
          startBrowser(false)
        }, 600)
        return
      }
      handlers.onError?.(e.error)
      finish(false)
    }
    r.onend = () => {
      running = false
      // Some phones end without a final result; give a late result a moment to arrive.
      if (!ended) endTimer = setTimeout(() => finish(true), 250)
    }

    try {
      r.start()
      running = true
      phase.value = 'listening'
    } catch {
      shared = null
      running = false
      finish(false)
      handlers.onError?.('start-failed')
    }
  }

  // --- Public -------------------------------------------------------------------

  function start() {
    if (phase.value !== 'idle') return
    if (engine.value === 'model') startModel()
    else if (engine.value === 'browser') startBrowser()
  }

  /** Stop listening and use what was heard. */
  function stop() {
    if (retryTimer) {
      clearTimeout(retryTimer)
      retryTimer = undefined
      phase.value = 'idle'
    }
    if (recording) recording.stop()
    else finishBrowser?.(true)
  }

  /** Stop listening and throw it away. */
  function cancel() {
    clearTimeout(retryTimer)
    retryTimer = undefined
    if (recording) {
      const r = recording
      recording = null
      r.cancel()
      level.value = 0
    } else finishBrowser?.(false)
    phase.value = 'idle'
  }

  onBeforeUnmount(cancel)
  return { supported, engine, phase, level, start, stop, cancel }
}
