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
 * Must be called straight from a tap: iPhone only lets audio start inside a user gesture.
 * Throws a DOMException named NotAllowedError when the microphone is blocked.
 */
export function recordPhrase(opts: RecordOptions = {}): Recording {
  const silenceMs = opts.silenceMs ?? 1300
  const noSpeechMs = opts.noSpeechMs ?? 7000
  const maxMs = opts.maxMs ?? 15000

  const Ctx = window.AudioContext ?? (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext
  const ctx = new Ctx()
  void ctx.resume()

  let finish: (keep: boolean, manual?: boolean) => void = () => {}
  const done = new Promise<Float32Array | null>((resolve, reject) => {
    const chunks: Float32Array[] = []
    let stream: MediaStream | null = null
    let processor: ScriptProcessorNode | null = null
    let ended = false
    let heard = false
    let noiseFloor = 0.004
    let lastLoud = 0
    const started = performance.now()

    finish = (keep, manual = false) => {
      if (ended) return
      ended = true
      processor?.disconnect()
      stream?.getTracks().forEach((t) => t.stop())
      const rate = ctx.sampleRate
      void ctx.close().catch(() => {})
      // A tap on stop keeps quiet speech the loudness check may have missed.
      if (!keep || (!heard && !(manual && chunks.length > 3))) return resolve(null)
      const all = new Float32Array(chunks.reduce((n, c) => n + c.length, 0))
      let at = 0
      for (const c of chunks) {
        all.set(c, at)
        at += c.length
      }
      resolve(resample(all, rate))
    }

    navigator.mediaDevices
      .getUserMedia({ audio: { channelCount: 1, echoCancellation: true, noiseSuppression: true, autoGainControl: true } })
      .then((s) => {
        stream = s
        if (ended) return finish(false)
        const source = ctx.createMediaStreamSource(s)
        // ScriptProcessor is old but works everywhere, iPhone included, without a separate worklet file.
        processor = ctx.createScriptProcessor(4096, 1, 1)
        const mute = ctx.createGain()
        mute.gain.value = 0
        source.connect(processor)
        processor.connect(mute)
        mute.connect(ctx.destination)
        processor.onaudioprocess = (ev) => {
          if (ended) return
          const data = ev.inputBuffer.getChannelData(0)
          chunks.push(new Float32Array(data))
          let sum = 0
          for (let i = 0; i < data.length; i++) sum += data[i]! * data[i]!
          const rms = Math.sqrt(sum / data.length)
          const now = performance.now()
          const elapsed = now - started
          // Learn the room's background noise in the first moment, then speech is clearly louder.
          if (elapsed < 400) noiseFloor = Math.max(noiseFloor, rms)
          const loud = rms > Math.max(0.015, noiseFloor * 2.5)
          if (loud) {
            if (!heard) opts.onSpeech?.()
            heard = true
            lastLoud = now
          }
          opts.onLevel?.(Math.min(1, rms * 12))
          if (heard && now - lastLoud > silenceMs) finish(true)
          else if (!heard && elapsed > noSpeechMs) finish(false)
          else if (elapsed > maxMs) finish(true)
        }
      })
      .catch((err) => {
        ended = true
        void ctx.close().catch(() => {})
        reject(err)
      })
  })

  return { stop: () => finish(true, true), cancel: () => finish(false), done }
}
