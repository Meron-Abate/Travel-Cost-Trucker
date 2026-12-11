// Copies the offline receipt-scanner files (Tesseract.js worker, WebAssembly cores and the
// English model) from node_modules into public/ocr/, so they are served from our own origin
// and can be cached by the service worker. Nothing is fetched from a CDN at runtime.
import { copyFileSync, existsSync, mkdirSync, statSync } from 'node:fs'
import { dirname, join } from 'node:path'
import { createRequire } from 'node:module'
import { fileURLToPath } from 'node:url'

const require = createRequire(import.meta.url)
const root = join(dirname(fileURLToPath(import.meta.url)), '..')
const out = join(root, 'public', 'ocr')
const pkgDir = (name) => dirname(require.resolve(`${name}/package.json`))

const files = [
  [join(pkgDir('tesseract.js'), 'dist', 'worker.min.js'), 'worker.min.js'],
  // LSTM-only cores: the worker picks one at runtime from the device's WebAssembly support.
  ...['tesseract-core-lstm.wasm.js', 'tesseract-core-simd-lstm.wasm.js', 'tesseract-core-relaxedsimd-lstm.wasm.js'].map((f) => [
    join(pkgDir('tesseract.js-core'), f),
    f,
  ]),
  // "best_int": accurate and compact (~3 MB) English model.
  [join(pkgDir('@tesseract.js-data/eng'), '4.0.0_best_int', 'eng.traineddata.gz'), 'eng.traineddata.gz'],
]

mkdirSync(out, { recursive: true })
for (const [src, name] of files) {
  const dest = join(out, name)
  if (existsSync(dest) && statSync(dest).size === statSync(src).size) continue
  copyFileSync(src, dest)
}
console.log(`OCR assets ready in public/ocr (${files.length} files)`)
