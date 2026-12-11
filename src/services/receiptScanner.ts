/**
 * On-device receipt reading. Everything runs in the browser (Tesseract.js / WebAssembly)
 * with files served from our own origin (/ocr/, copied by scripts/copy-ocr-assets.mjs),
 * so a receipt can be scanned with no internet once the scanner has been cached.
 */
import { parseReceiptText, type ReceiptGuess } from './receiptParser'

const OCR_CACHE = 'ocr-assets'
const ocrUrl = (file = '') => new URL(`${import.meta.env.BASE_URL}ocr/${file}`, location.origin).href

export type ScanPhase = 'loading' | 'reading'
export interface ScanProgress {
  phase: ScanPhase
  /** 0–1 while reading, otherwise null. */
  progress: number | null
}

export interface ScanResult extends ReceiptGuess {
  text: string
}

async function decode(file: Blob): Promise<ImageBitmap | HTMLImageElement> {
  if ('createImageBitmap' in window) {
    try {
      // Applies the photo's EXIF rotation, so phone pictures are upright.
      return await createImageBitmap(file, { imageOrientation: 'from-image' })
    } catch {
      /* fall back below (e.g. HEIC on some browsers) */
    }
  }
  const url = URL.createObjectURL(file)
  try {
    const img = new Image()
    img.src = url
    await img.decode()
    return img
  } catch {
    throw new Error('This photo format could not be opened. Try a JPEG or PNG photo.')
  } finally {
    URL.revokeObjectURL(url)
  }
}

function draw(source: ImageBitmap | HTMLImageElement, maxSide: number, minSide = 0): HTMLCanvasElement {
  const w = source.width
  const h = source.height
  const longest = Math.max(w, h)
  // Shrink large photos; enlarge small ones (OCR needs letters ~20–30 px tall).
  const scale = longest > maxSide ? maxSide / longest : longest < minSide ? minSide / longest : 1
  const canvas = document.createElement('canvas')
  canvas.width = Math.round(w * scale)
  canvas.height = Math.round(h * scale)
  const ctx = canvas.getContext('2d')!
  ctx.drawImage(source, 0, 0, canvas.width, canvas.height)
  return canvas
}

/** Grayscale + contrast stretch: noticeably better OCR on faded thermal paper. */
function enhanceForOcr(canvas: HTMLCanvasElement): HTMLCanvasElement {
  const ctx = canvas.getContext('2d', { willReadFrequently: true })!
  const img = ctx.getImageData(0, 0, canvas.width, canvas.height)
  const d = img.data
  let min = 255
  let max = 0
  for (let i = 0; i < d.length; i += 4) {
    const g = 0.299 * d[i]! + 0.587 * d[i + 1]! + 0.114 * d[i + 2]!
    d[i] = g
    if (g < min) min = g
    if (g > max) max = g
  }
  const range = Math.max(1, max - min)
  for (let i = 0; i < d.length; i += 4) {
    const v = ((d[i]! - min) / range) * 255
    d[i] = d[i + 1] = d[i + 2] = v
  }
  ctx.putImageData(img, 0, 0)
  return canvas
}

function toJpeg(canvas: HTMLCanvasElement, quality = 0.72): Promise<Blob> {
  return new Promise((resolve, reject) =>
    canvas.toBlob((b) => (b ? resolve(b) : reject(new Error('Could not save the photo.'))), 'image/jpeg', quality),
  )
}

async function createOcrWorker(onProgress?: (p: ScanProgress) => void) {
  const { createWorker, PSM } = await import('tesseract.js')
  const worker = await createWorker('eng', 1, {
    workerPath: ocrUrl('worker.min.js'),
    corePath: ocrUrl(),
    langPath: ocrUrl(),
    // A real (not blob:) worker URL, so its downloads go through the service worker cache.
    workerBlobURL: false,
    logger: (m: { status: string; progress: number }) => {
      if (m.status === 'recognizing text') onProgress?.({ phase: 'reading', progress: m.progress })
    },
  })
  // Read as one uniform block, line by line, so each label stays with the price on its right
  // (column modes split the prices into a separate column and lose that pairing).
  await worker.setParameters({ tessedit_pageseg_mode: PSM.SINGLE_BLOCK, preserve_interword_spaces: '1' })
  return worker
}

/**
 * Decode a photo once and produce both the compact copy kept with the expense
 * (~150–300 KB JPEG) and an enhanced copy for text recognition.
 */
export async function preparePhoto(file: Blob): Promise<{ photo: Blob; ocrImage: HTMLCanvasElement }> {
  const source = await decode(file)
  try {
    const photo = await toJpeg(draw(source, 1400))
    return { photo, ocrImage: enhanceForOcr(draw(source, 2000, 1600)) }
  } finally {
    if ('close' in source) source.close()
  }
}

/** Read the receipt text on this device and guess the amount. */
export async function readReceipt(ocrImage: HTMLCanvasElement, onProgress?: (p: ScanProgress) => void): Promise<ScanResult> {
  onProgress?.({ phase: 'loading', progress: null })
  let worker: Awaited<ReturnType<typeof createOcrWorker>>
  try {
    worker = await createOcrWorker(onProgress)
  } catch {
    throw new Error(
      navigator.onLine
        ? 'The receipt scanner could not start. The photo is still attached; enter the amount yourself.'
        : 'The receipt scanner is not on this device yet. Connect to the internet once and use Settings → Offline. The photo is still attached.',
    )
  }
  try {
    const { data } = await worker.recognize(ocrImage)
    if (import.meta.env.DEV) console.debug(`[receipt OCR]\n${data.text}`)
    return { ...parseReceiptText(data.text), text: data.text }
  } finally {
    void worker.terminate()
  }
}

/** True when the scanner files are in the offline cache (production builds only). */
export async function isScannerReadyOffline(): Promise<boolean> {
  if (!('caches' in window) || !(await caches.has(OCR_CACHE))) return false
  const keys = (await (await caches.open(OCR_CACHE)).keys()).map((r) => new URL(r.url).pathname)
  return (
    keys.some((k) => k.endsWith('/worker.min.js')) &&
    keys.some((k) => k.endsWith('lstm.wasm.js')) &&
    keys.some((k) => k.endsWith('/eng.traineddata.gz'))
  )
}

/** Download (and cache) exactly the scanner files this device needs, by starting it once. */
export async function prepareScannerForOffline(): Promise<void> {
  const worker = await createOcrWorker()
  await worker.terminate()
}

/**
 * Called once after start-up: when the app is installed/controlled by the service worker,
 * online and not in data-saver mode, quietly cache the scanner if it isn't yet.
 */
export async function autoPrepareScanner(): Promise<void> {
  try {
    const conn = (navigator as Navigator & { connection?: { saveData?: boolean } }).connection
    if (!navigator.onLine || conn?.saveData || !('serviceWorker' in navigator)) return
    if (!navigator.serviceWorker.controller) return
    if (await isScannerReadyOffline()) return
    await prepareScannerForOffline()
  } catch {
    /* best effort: the user can retry from Settings */
  }
}
