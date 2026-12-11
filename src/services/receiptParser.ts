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

/**
 * Receipts name the amount paid in many ways. Labels are ranked:
 *   FINAL   - wording that can only mean the amount to pay ("amount paid", "balance due", "grand total")
 *   TOTALISH - general words ("total", "amount", "balance", "net", "montant", "betrag" ...)
 *   PAYMENT - the card line, which shows what was actually charged ("VISA 34.65")
 */
const FINAL =
  /grand\s*total|total\s*\(?\s*incl|total\s*(amount|due|to\s*pay|payable|paid|incl|inc\b|aed|usd|eur|sar|etb|gbp)|amount\s*(due|payable|to\s*pay|paid|charged)|(paid|payment)\s*amount|balance\s*(due|to\s*pay|payable)|net\s*(payable|to\s*pay)|you\s*pay|to\s*be\s*paid|total\s*ttc|(à|a)\s*payer|montant\s*(total|d[uû]|ttc)|net\s*(à|a)\s*payer|gesamt(betrag)?|zu\s*zahlen|endbetrag|importe\s*(total|a\s*pagar)|total\s*a\s*pagar|totaal|toplam|итого|к\s*оплате|الإجمالي|المجموع|الاجمالي|المبلغ\s*المستحق|合計|合计|总计|ጠቅላላ/i
const TOTALISH =
  /\btotal\b|\btot\b|\bamount\b|\bamt\b|\bbalance\b|\bdue\b|\bpayable\b|\bto\s*pay\b|\bnet\b|\bsum\b|\bsumme\b|\bbetrag\b|\bmontant\b|\bimporte\b|\btotale\b|\bpagar\b|\bpaid\b/i
const PAYMENT = /\b(visa|master\s*card|mastercard|amex|debit|credit|card|mada|apple\s*pay|google\s*pay|telebirr|cbe\s*birr|pos)\b/i
/** Not the amount paid: partial sums, taxes, money handed over or given back, counts and IDs. */
const EXCLUDE =
  /sub\s*-?\s*total|\btax\b|\bvat\b|\btva\b|mwst|\bgst\b|service\s*charge|\btips?\b|gratuity|change|\bcash\b|tender|discount|saving|rounding|points|loyalty|\bqty\b|quantity|\btel\b|phone|invoice\s*no|receipt\s*no|bill\s*no|\btrn\b|card\s*no|\bno\.?\s*[:#]|\bitems?\b|\bauth|\bref\b|terminal|\btid\b|\bmid\b/i
const SUBTOTAL = /sub\s*-?\s*total|zwischensumme|sous[\s-]*total/i
const TAXLIKE = /\btax\b|\bvat\b|\btva\b|mwst|\bgst\b|service\s*charge/i
const CASH = /\bcash\b|tender|\bbar\b|espèces|efectivo/i
const CHANGE = /change|rückgeld|monnaie|cambio/i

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

interface LineInfo {
  line: string
  nums: Found[]
}

/** The amount on a labelled line: the right-most number, or the next line's if the label stands alone. */
function amountFor(lines: LineInfo[], index: number): { found: Found; line: string } | null {
  const own = lines[index]!
  const pick = own.nums.at(-1)
  if (pick) return { found: pick, line: own.line }
  const next = lines[index + 1]
  if (next && !EXCLUDE.test(next.line) && next.nums.length) return { found: next.nums.at(-1)!, line: `${own.line} ${next.line}` }
  return null
}

const close = (a: number, b: number) => Math.abs(a - b) < 0.005

export function parseReceiptText(text: string): ReceiptGuess {
  const lines: LineInfo[] = text
    .split(/\r?\n/)
    .map((l) => l.trim())
    .filter(Boolean)
    .map((line) => ({ line, nums: numbersInLine(line) }))

  type Scored = { value: number; score: number; line: string }
  const scored: Scored[] = []
  const add = (index: number, score: number, needDecimals = false) => {
    const a = amountFor(lines, index)
    if (!a || (needDecimals && !a.found.hasDecimals)) return
    scored.push({ value: a.found.value, score: score + (a.found.hasDecimals ? 0.5 : 0), line: a.line })
  }

  // Values we can check the arithmetic with.
  let subtotal: number | null = null
  let taxes = 0
  let cash: number | null = null
  let change: number | null = null

  for (const [index, l] of lines.entries()) {
    const { line } = l
    const value = l.nums.at(-1)?.value ?? null
    if (SUBTOTAL.test(line)) {
      if (value !== null) subtotal = value
      continue
    }
    if (TAXLIKE.test(line) && !FINAL.test(line) && value !== null) taxes += value
    if (CHANGE.test(line) && value !== null) change = value
    else if (CASH.test(line) && value !== null) cash = value

    if (FINAL.test(line)) add(index, 4)
    else if (EXCLUDE.test(line)) continue
    else if (TOTALISH.test(line)) add(index, 3)
    else if (PAYMENT.test(line)) add(index, 2, true)
  }

  // The amount paid usually adds up: cash − change, or subtotal + taxes.
  const checks: { value: number; why: string }[] = []
  if (cash !== null && change !== null && cash > change) {
    checks.push({ value: Math.round((cash - change) * 100) / 100, why: `cash ${cash} − change ${change}` })
  }
  if (subtotal !== null && taxes > 0) {
    checks.push({ value: Math.round((subtotal + taxes) * 100) / 100, why: `subtotal ${subtotal} + tax ${Math.round(taxes * 100) / 100}` })
  }
  for (const s of scored) if (checks.some((c) => close(c.value, s.value))) s.score += 1.5

  const all = lines.flatMap((l) => l.nums)
  const unique = (values: number[]) => [...new Set(values)].sort((a, b) => b - a)
  const moneyLike = all.filter((n) => n.hasDecimals).map((n) => n.value)
  const currency = detectCurrency(text)
  const merchant = detectMerchant(lines.map((l) => l.line))
  const candidates = (first: number | null) =>
    unique([...scored.map((s) => s.value), ...checks.map((c) => c.value), ...moneyLike])
      .filter((v) => v !== first)
      .slice(0, 6)

  if (scored.length) {
    const best = Math.max(...scored.map((s) => s.score))
    // Among equally strong lines, the largest is the final total (totals ≥ partial sums).
    const top = scored.filter((s) => s.score === best).sort((a, b) => b.value - a.value)[0]!
    return { amount: top.value, currency, confidence: 'high', sourceLine: top.line, candidates: candidates(top.value), merchant }
  }
  // No readable label, but the numbers add up.
  const check = checks[0]
  if (check) {
    return { amount: check.value, currency, confidence: 'high', sourceLine: check.why, candidates: candidates(check.value), merchant }
  }
  // Last resort: the largest amount that is not cash handed over, change or tax.
  const usable = lines
    .filter((l) => !EXCLUDE.test(l.line) || PAYMENT.test(l.line))
    .flatMap((l) => l.nums.filter((n) => n.hasDecimals).map((n) => n.value))
  const pool = usable.length ? usable : moneyLike
  if (pool.length) {
    const amount = Math.max(...pool)
    return { amount, currency, confidence: 'low', sourceLine: null, candidates: candidates(amount), merchant }
  }
  return { amount: null, currency, confidence: 'none', sourceLine: null, candidates: candidates(null), merchant }
}
