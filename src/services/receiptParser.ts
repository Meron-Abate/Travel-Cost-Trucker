import { CURRENCY_CODES, type CurrencyCode } from '@/constants/currencies'

/**
 * Turns the raw text of a scanned receipt into a best guess for the amount paid.
 * Pure and synchronous so it can be unit-tested without OCR.
 *
 * Strategy: prefer the amount on a "total"-like line (in several languages), skip
 * lines that are clearly not the amount paid (subtotal, tax, cash tendered, change),
 * and fall back to the largest money-looking number when no total line is found.
 */

export interface ReceiptGuess {
  /** Best guess for the total paid, or null if no amount was found. */
  amount: number | null
  /** Currency printed on the receipt, if it is one the app supports. */
  currency: CurrencyCode | null
  /** high = found on a "total" line; low = largest number on the receipt. */
  confidence: 'high' | 'low' | 'none'
  /** The receipt line the amount came from, to show the user. */
  sourceLine: string | null
  /** Other plausible amounts (largest first), so the user can pick another with one tap. */
  candidates: number[]
  /** A likely shop name (first wordy line), or null. */
  merchant: string | null
}

/** Lines that state the amount to pay. Checked before the exclusions. */
const STRONG_TOTAL =
  /grand\s*total|total\s*\(?\s*incl|total\s*(amount|due|to\s*pay|payable|incl|inc\b|aed|usd|eur|sar|etb|gbp)|amount\s*(due|payable|to\s*pay)|balance\s*due|net\s*(amount|total|payable)|total\s*ttc|(à|a)\s*payer|gesamt(betrag)?|zu\s*zahlen|importe\s*total|total\s*a\s*pagar|totale|toplam|итого|الإجمالي|المجموع|الاجمالي|合計|合计|总计/i
const TOTAL = /\btotal\b|\btot\b|\bamount\b|\bsumme\b|\bsum\b|\bto\s*pay\b|\bnet\b/i
const EXCLUDE =
  /sub\s*-?\s*total|\btax\b|\bvat\b|\btva\b|mwst|\bgst\b|service\s*charge|\btips?\b|change|\bcash\b|tender|\bpaid\b|discount|saving|rounding|points|\bqty\b|quantity|\btel\b|phone|invoice\s*no|receipt\s*no|\btrn\b|card\s*no|\bitems?\b|\bvisa\b|mastercard|\bauth/i
const SUBTOTAL = /sub\s*-?\s*total/i

const CURRENCY_HINTS: [RegExp, CurrencyCode][] = [
  [/€|\beur\b|\beuro?s?\b/i, 'EUR'],
  [/£|\bgbp\b/i, 'GBP'],
  [/\baed\b|\bdhs?\b|\bdirhams?\b|د\.?\s?إ/i, 'AED'],
  [/\bsar\b|\bsr\b|\briyals?\b|ر\.?\s?س/i, 'SAR'],
  [/\betb\b|\bbirr\b|ብር/i, 'ETB'],
  [/\busd\b|us\s?\$|\$/i, 'USD'],
]

/**
 * Parse a number as printed on a receipt: "1,234.50", "1.234,50", "1'234.50", "12.5", "1234".
 * A separator followed by exactly 1–2 trailing digits is the decimal point; other
 * separators group thousands. Returns null for things that don't look like money.
 */
export function parseReceiptNumber(raw: string): number | null {
  // Apostrophes group thousands in some countries (1'234.50).
  const s = raw.trim().replace(/['’]/g, ',')
  if (!/^\d[\d.,]*$/.test(s)) return null
  const lastSep = Math.max(s.lastIndexOf('.'), s.lastIndexOf(','))
  let normalized: string
  if (lastSep === -1) {
    normalized = s
  } else {
    const decimals = s.length - lastSep - 1
    if (decimals >= 1 && decimals <= 2) {
      // Any separators before the decimal point must group thousands properly.
      if (!/^\d+$|^\d{1,3}([.,]\d{3})+$/.test(s.slice(0, lastSep))) return null
      normalized = s.slice(0, lastSep).replace(/[.,]/g, '') + '.' + s.slice(lastSep + 1)
    } else if (decimals === 3) {
      // "1,234" / "12.500": thousands grouping, but only if every group has 3 digits.
      if (!/^\d{1,3}([.,]\d{3})+$/.test(s)) return null
      normalized = s.replace(/[.,]/g, '')
    } else {
      return null
    }
  }
  const value = Number(normalized)
  return Number.isFinite(value) && value > 0 ? value : null
}

interface Found {
  value: number
  hasDecimals: boolean
}

/** Money-looking numbers in a line, ignoring dates, times, percentages and long IDs. */
export function numbersInLine(line: string): Found[] {
  const cleaned = line
    // Dates and times
    .replace(/\b\d{1,4}[./-]\d{1,2}[./-]\d{1,4}\b/g, ' ')
    .replace(/\b\d{1,2}:\d{2}(:\d{2})?\b/g, ' ')
    // Percentages (tax rates)
    .replace(/\d+(?:[.,]\d+)?\s?%/g, ' ')
    // Common OCR confusions inside numbers: O→0, l/I→1 between digits
    .replace(/(?<=\d)[oO](?=\d)|(?<=\d[.,])[oO]|[oO](?=[.,]\d)/g, '0')
    .replace(/(?<=\d)[lI](?=\d)/g, '1')
  const out: Found[] = []
  const re = /\d{1,3}(?:[,.'’]\d{3})+(?:[.,]\d{1,2})?|\d+(?:[.,]\d{1,2})?/g
  for (const m of cleaned.matchAll(re)) {
    const raw = m[0]
    const digits = raw.replace(/\D/g, '')
    // Long digit runs without decimals are card numbers, phone numbers or IDs.
    if (digits.length > 7 && !/[.,]\d{1,2}$/.test(raw)) continue
    const value = parseReceiptNumber(raw)
    if (value === null) continue
    out.push({ value, hasDecimals: /[.,]\d{1,2}$/.test(raw) })
  }
  return out
}

export function detectCurrency(text: string): CurrencyCode | null {
  for (const [re, code] of CURRENCY_HINTS) {
    if (re.test(text) && (CURRENCY_CODES as string[]).includes(code)) return code
  }
  return null
}

function detectMerchant(lines: string[]): string | null {
  for (const line of lines.slice(0, 6)) {
    const letters = (line.match(/\p{L}/gu) ?? []).length
    if (letters >= 4 && letters / line.replace(/\s/g, '').length >= 0.7 && line.length <= 40) {
      if (/receipt|invoice|tax|welcome|thank/i.test(line)) continue
      return line.replace(/\s+/g, ' ').trim()
    }
  }
  return null
}

export function parseReceiptText(text: string): ReceiptGuess {
  const lines = text
    .split(/\r?\n/)
    .map((l) => l.trim())
    .filter(Boolean)

  type Scored = { value: number; score: number; line: string; index: number }
  const scored: Scored[] = []
  const all: Found[] = []

  lines.forEach((line, index) => {
    const nums = numbersInLine(line)
    all.push(...nums)

    let score = 0
    if (SUBTOTAL.test(line)) score = 0
    else if (STRONG_TOTAL.test(line)) score = 3
    else if (TOTAL.test(line) && !EXCLUDE.test(line)) score = 2
    if (!score) return

    // The amount is usually on the same line; sometimes printed on the next one.
    let source = nums
    let sourceLine = line
    if (!source.length && lines[index + 1] && !EXCLUDE.test(lines[index + 1]!)) {
      source = numbersInLine(lines[index + 1]!)
      sourceLine = `${line} ${lines[index + 1]}`
    }
    // The right-most number on a total line is the amount (left ones are often counts).
    const pick = source.at(-1)
    if (pick) scored.push({ value: pick.value, score: score + (pick.hasDecimals ? 0.5 : 0), line: sourceLine, index })
  })

  const unique = (values: number[]) => [...new Set(values)].sort((a, b) => b - a)
  const moneyLike = all.filter((n) => n.hasDecimals).map((n) => n.value)
  const candidates = unique([...scored.map((s) => s.value), ...moneyLike]).slice(0, 6)
  const currency = detectCurrency(text)
  const merchant = detectMerchant(lines)

  if (scored.length) {
    const best = Math.max(...scored.map((s) => s.score))
    // Among equally strong total lines, the largest is the final total (totals ≥ partial sums).
    const top = scored.filter((s) => s.score === best).sort((a, b) => b.value - a.value)[0]!
    return { amount: top.value, currency, confidence: 'high', sourceLine: top.line, candidates, merchant }
  }
  if (moneyLike.length) {
    const amount = Math.max(...moneyLike)
    return { amount, currency, confidence: 'low', sourceLine: null, candidates, merchant }
  }
  return { amount: null, currency, confidence: 'none', sourceLine: null, candidates, merchant }
}
