import { onBeforeUnmount, ref } from 'vue'

/**
 * Speech to text with the browser's built-in recognizer (Web Speech API).
 * Chrome on Android sends audio to its speech service, so it usually needs internet;
 * Safari on iPhone uses Siri's recognizer, which can work on the device. When it is
 * missing (Firefox, some in-app browsers) `supported` is false and the mic is hidden.
 */

interface RecognitionResult {
  isFinal: boolean
  0: { transcript: string }
}
interface RecognitionEvent {
  resultIndex: number
  results: ArrayLike<RecognitionResult>
}
interface Recognition {
  lang: string
  interimResults: boolean
  continuous: boolean
  maxAlternatives: number
  start(): void
  stop(): void
  abort(): void
  onresult: ((e: RecognitionEvent) => void) | null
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
    case 'service-not-allowed':
      return 'Microphone is blocked. Allow it for this site in your browser settings, or type instead.'
    case 'network':
      return online
        ? 'Voice service did not answer. Try again, or type instead.'
        : "Voice needs internet on this phone. Type instead, or use your keyboard's mic button."
    case 'audio-capture':
      return 'No microphone found.'
    case 'no-speech':
      return "Didn't hear anything. Tap the mic and say e.g. “water 5 dirhams”."
    default:
      return 'Voice input stopped. Try again, or type instead.'
  }
}

export function useVoiceInput(handlers: {
  /** Live text while speaking. */
  onInterim?: (text: string) => void
  /** Everything said, once the person stops. */
  onFinal: (text: string) => void
  onError?: (code: string) => void
}) {
  const Ctor = recognizerClass()
  const supported = Ctor !== null
  const listening = ref(false)
  let rec: Recognition | null = null

  function start() {
    if (!Ctor || listening.value) return
    rec = new Ctor()
    rec.lang = language()
    rec.interimResults = true
    rec.continuous = false
    rec.maxAlternatives = 1
    let finalText = ''
    rec.onresult = (e) => {
      let interim = ''
      for (let i = e.resultIndex; i < e.results.length; i++) {
        const r = e.results[i]!
        if (r.isFinal) finalText += `${r[0].transcript} `
        else interim += r[0].transcript
      }
      handlers.onInterim?.(`${finalText}${interim}`.trim())
    }
    rec.onerror = (e) => {
      // "aborted" is our own stop(); not an error for the person.
      if (e.error !== 'aborted') handlers.onError?.(e.error)
      finalText = ''
    }
    rec.onend = () => {
      listening.value = false
      rec = null
      if (finalText.trim()) handlers.onFinal(finalText.trim())
    }
    try {
      rec.start()
      listening.value = true
    } catch {
      rec = null
      handlers.onError?.('start-failed')
    }
  }

  /** Stop listening and keep what was heard. */
  function stop() {
    rec?.stop()
  }

  /** Stop listening and throw away what was heard. */
  function cancel() {
    if (!rec) return
    rec.onresult = null
    rec.onend = () => {
      listening.value = false
      rec = null
    }
    rec.abort()
  }

  onBeforeUnmount(cancel)
  return { supported, listening, start, stop, cancel }
}
