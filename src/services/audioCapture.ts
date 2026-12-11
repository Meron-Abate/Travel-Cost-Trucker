/**
 * Records one spoken phrase from the microphone as 16 kHz mono samples (what Whisper expects).
 * Stops by itself after a short silence once speech was heard, after a maximum length,
 * or when stop() is called. Nothing is uploaded: the samples stay in memory.
 */

export const WHISPER_RATE = 16_000

export interface Recording {
  /** Finish now and keep what was said. */
  stop(): void
  /** Finish now and throw it away. */
  cancel(): void
  /** The phrase, or null when nothing was said (or it was cancelled). */
  done: Promise<Float32Array | null>
}

export interface RecordOptions {
  /** Live loudness 0..1, for the mic animation. */
  onLevel?: (level: number) => void
  /** Called once when the first speech is heard. */
  onSpeech?: () => void
  /** How long a pause ends the phrase. */
  silenceMs?: number
  /** Give up when nothing is said for this long. */
  noSpeechMs?: number
  maxMs?: number
}

/** Plain average down-sampling; good enough for speech and needs no extra audio graph. */
export function resample(input: Float32Array, fromRate: number, toRate = WHISPER_RATE): Float32Array {
  if (fromRate === toRate) return input
  const ratio = fromRate / toRate
  const out = new Float32Array(Math.floor(input.length / ratio))
  for (let i = 0; i < out.length; i++) {
    const start = Math.floor(i * ratio)
    const end = Math.min(input.length, Math.floor((i + 1) * ratio))
    let sum = 0
    for (let j = start; j < end; j++) sum += input[j]!
    out[i] = end > start ? sum / (end - start) : input[start] ?? 0
  }
  return out
}

/**
 * One audio engine for the whole session. iPhone can hand a later recording a silent
 * microphone when every recording creates and closes its own AudioContext.
 */
let sharedCtx: AudioContext | null = null

function audioContext(): AudioContext {
  if (!sharedCtx || sharedCtx.state === 'closed') {
    const Ctx = window.AudioContext ?? (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext
    sharedCtx = new Ctx()
  }
  // Must happen inside the tap on iPhone.
  void sharedCtx.resume().catch(() => {})
  return sharedCtx
}

/** The microphone gave no sound at all (not even background noise). */
export class SilentMicError extends Error {
  constructor() {
    super('The microphone gave no sound.')
    this.name = 'SilentMicError'
  }
}

/**
 * Must be called straight from a tap: iPhone only lets audio start inside a user gesture.
 * Rejects with a DOMException named NotAllowedError when the microphone is blocked, and with
 * SilentMicError when the microphone stays silent even after one automatic retry.
 */
export function recordPhrase(opts: RecordOptions = {}): Recording {
  const silenceMs = opts.silenceMs ?? 1300
  const noSpeechMs = opts.noSpeechMs ?? 7000
  const maxMs = opts.maxMs ?? 15000
  const ctx = audioContext()

  let finish: (keep: boolean, manual?: boolean) => void = () => {}
  const done = new Promise<Float32Array | null>((resolve, reject) => {
    const chunks: Float32Array[] = []
    let stream: MediaStream | null = null
    let source: MediaStreamAudioSourceNode | null = null
    let processor: ScriptProcessorNode | null = null
    let mute: GainNode | null = null
    let ended = false
    let heard = false
    let noiseFloor = 0.004
    let lastLoud = 0
    let started = 0
    /** When the current microphone stream started, and when it last gave any real sound. */
    let streamAt = 0
    let lastSignal = 0
    let lastFrame = 0
    let retried = false

    const release = () => {
      if (processor) processor.onaudioprocess = null
      processor?.disconnect()
      source?.disconnect()
      mute?.disconnect()
      stream?.getTracks().forEach((t) => t.stop())
      processor = source = mute = stream = null
    }

    finish = (keep, manual = false) => {
      if (ended) return
      ended = true
      clearInterval(watchdog)
      release()
      // Keep the engine for the next recording, just pause it.
      void ctx.suspend().catch(() => {})
      // A tap on stop keeps quiet speech the loudness check may have missed.
      if (!keep || (!heard && !(manual && chunks.length > 3))) return resolve(null)
      const all = new Float32Array(chunks.reduce((n, c) => n + c.length, 0))
      let at = 0
      for (const c of chunks) {
        all.set(c, at)
        at += c.length
      }
      resolve(resample(all, ctx.sampleRate))
    }

    const fail = (err: unknown) => {
      if (ended) return
      ended = true
      clearInterval(watchdog)
      release()
      void ctx.suspend().catch(() => {})
      reject(err)
    }

    const connect = () =>
      navigator.mediaDevices
        .getUserMedia({ audio: { channelCount: 1, echoCancellation: true, noiseSuppression: true, autoGainControl: true } })
        .then((s) => {
          if (ended) return s.getTracks().forEach((t) => t.stop())
          stream = s
          source = ctx.createMediaStreamSource(s)
          // ScriptProcessor is old but works everywhere, iPhone included, without a separate worklet file.
          processor = ctx.createScriptProcessor(4096, 1, 1)
          mute = ctx.createGain()
          mute.gain.value = 0
          source.connect(processor)
          processor.connect(mute)
          mute.connect(ctx.destination)
          streamAt = performance.now()
          started = streamAt
          lastSignal = 0
          lastFrame = 0
          void ctx.resume().catch(() => {})
          processor.onaudioprocess = (ev) => {
            if (ended) return
            const data = ev.inputBuffer.getChannelData(0)
            chunks.push(new Float32Array(data))
            let sum = 0
            let peak = 0
            for (let i = 0; i < data.length; i++) {
              const v = data[i]!
              sum += v * v
              if (v > peak) peak = v
              else if (-v > peak) peak = -v
            }
            const now = performance.now()
            lastFrame = now
            if (peak > 0) lastSignal = now
            const rms = Math.sqrt(sum / data.length)
            // Learn the room's background noise in the first moment, then speech is clearly louder.
            if (now - started < 400) noiseFloor = Math.max(noiseFloor, rms)
            if (rms > Math.max(0.015, noiseFloor * 2.5)) {
              if (!heard) opts.onSpeech?.()
              heard = true
              lastLoud = now
            }
            opts.onLevel?.(Math.min(1, rms * 12))
          }
        })

    // Decisions run on a timer, not only on incoming audio, so a microphone that delivers
    // nothing can never leave it stuck on "Listening…".
    const watchdog = setInterval(() => {
      if (ended) return
      const now = performance.now()
      if (ctx.state !== 'running') void ctx.resume().catch(() => {})
      if (streamAt && now - streamAt > 1800) {
        // No audio at all, or only exact zeros (a muted iPhone mic; real rooms are never perfectly silent).
        const noFrames = lastFrame === 0
        const allZero = !noFrames && lastSignal === 0
        if (noFrames && retried) return fail(new SilentMicError())
        if ((noFrames || allZero) && !retried) {
          // Ask for the microphone again once: usually fixes a silent iPhone mic.
          retried = true
          release()
          streamAt = 0
          chunks.length = 0
          connect().catch(fail)
          return
        }
      }
      // Timers count only once the microphone is on (not while the permission prompt is open).
      if (!streamAt) return
      if (heard && now - lastLoud > silenceMs) finish(true)
      else if (!heard && now - started > noSpeechMs) finish(false)
      else if (now - started > maxMs) finish(true)
    }, 200)

    connect().catch(fail)
  })

  return { stop: () => finish(true, true), cancel: () => finish(false), done }
}
