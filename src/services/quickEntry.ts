import type { CurrencyCode, ExpenseCategory, PaymentMethod, PlanItem, PlanKind } from '@/types'
import { parseReceiptNumber } from './receiptParser'

/**
 * Quick entry: turn one typed line such as "mentos 20 aed", "taxi 35dh card" or
 * "water 5, coffee 18" into structured expenses (or plan items). Pure, offline, tested.
 */

export interface QuickEntry {
  /** What the user typed for this item, trimmed. */
  raw: string
  description: string
  amount: number | null
  currency: CurrencyCode | null
  /** Best guess from keywords; null when nothing matched. */
  category: ExpenseCategory | null
  paymentMethod: PaymentMethod | null
}

/** Words for each supported currency. Short forms only count right next to a number. */
const CURRENCY_WORDS: [CurrencyCode, RegExp][] = [
  ['AED', /^(aed|dhs?|dirhams?|درهم|د\.?إ)$/i],
  ['USD', /^(usd|\$|us\$|dollars?|bucks?)$/i],
  ['EUR', /^(eur|€|euros?)$/i],
  ['GBP', /^(gbp|£|pounds?|quid)$/i],
  ['SAR', /^(sar|sr|riyals?|rials?|ريال|ر\.?س)$/i],
  ['ETB', /^(etb|birr|br|ብር)$/i],
]
const CODES: CurrencyCode[] = ['AED', 'USD', 'EUR', 'GBP', 'SAR', 'ETB']

const PAYMENT_WORDS: [PaymentMethod, RegExp][] = [
  ['card', /^(card|visa|mastercard|debit|credit|apple ?pay|by card)$/i],
  ['cash', /^(cash|by cash)$/i],
  ['bank_transfer', /^(transfer|bank|telebirr)$/i],
]

/** Keywords → category. Checked in this order, so specific words win over generic ones. */
const CATEGORY_WORDS: [ExpenseCategory, string[]][] = [
  ['flights', ['flight', 'airline', 'airfare', 'plane', 'baggage', 'luggage fee', 'emirates', 'flydubai', 'ethiopian airlines']],
  ['accommodation', ['hotel', 'hostel', 'airbnb', 'room', 'apartment', 'booking', 'lodge', 'resort', 'stay']],
  ['connectivity', ['sim', 'esim', 'data', 'internet', 'wifi', 'wi-fi', 'du', 'etisalat', 'roaming', 'recharge', 'top up', 'topup', 'airtime']],
  ['transport', ['taxi', 'uber', 'careem', 'bolt', 'ride', 'metro', 'bus', 'tram', 'train', 'ferry', 'abra', 'boat', 'fuel', 'petrol', 'gas', 'parking', 'toll', 'nol', 'car rental', 'transfer', 'ticket metro']],
  ['entertainment', ['museum', 'ticket', 'tickets', 'tour', 'safari', 'cinema', 'movie', 'show', 'concert', 'park', 'zoo', 'aquarium', 'burj', 'frame', 'desert', 'cruise', 'club', 'game', 'entry', 'entrance']],
  ['food', ['food', 'eat', 'lunch', 'dinner', 'breakfast', 'brunch', 'snack', 'coffee', 'tea', 'karak', 'juice', 'water', 'soda', 'cola', 'coke', 'pepsi', 'mentos', 'candy', 'chocolate', 'gum', 'ice cream', 'icecream', 'shawarma', 'falafel', 'burger', 'pizza', 'kfc', 'mcdonalds', "mcdonald's", 'restaurant', 'cafe', 'café', 'bakery', 'bread', 'dates', 'fruit', 'groceries', 'grocery', 'supermarket', 'carrefour', 'lulu', 'meal', 'drink', 'drinks', 'beer', 'wine', 'injera', 'macchiato', 'buna', 'starbucks']],
  ['shopping', ['shop', 'shopping', 'mall', 'souk', 'market', 'gift', 'gifts', 'souvenir', 'souvenirs', 'perfume', 'oud', 'gold', 'bracelet', 'ring', 'watch', 'shirt', 't-shirt', 'tshirt', 'dress', 'shoes', 'sneakers', 'bag', 'clothes', 'jacket', 'abaya', 'phone', 'iphone', 'laptop', 'pc', 'computer', 'tablet', 'ipad', 'charger', 'cable', 'headphones', 'airpods', 'camera', 'electronics', 'cosmetics', 'makeup', 'toys', 'medicine', 'pharmacy']],
]

const escape = (s: string) => s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')
const CATEGORY_RES: [ExpenseCategory, RegExp][] = CATEGORY_WORDS.map(([cat, words]) => [
  cat,
  // Plurals count too: "coffees", "taxis".
  new RegExp(`(^|[^\\p{L}])(${words.map(escape).join('|')})(?:e?s)?(?=$|[^\\p{L}])`, 'iu'),
])

export function guessCategory(text: string): ExpenseCategory | null {
  for (const [cat, re] of CATEGORY_RES) if (re.test(text)) return cat
  return null
}

function currencyOf(word: string): CurrencyCode | null {
  for (const [code, re] of CURRENCY_WORDS) if (re.test(word)) return code
  return null
}

/** One edit away from a currency code, e.g. "eed" → AED. Only used for letters glued to a number. */
function fuzzyCode(word: string): CurrencyCode | null {
  const w = word.toUpperCase()
  if (w.length !== 3) return null
  return CODES.find((c) => [...c].filter((ch, i) => ch !== w[i]).length === 1) ?? null
}

/** "20", "20.5", "1,200", "1.200,50", "1.5k", "2k" → number. */
function parseAmountToken(token: string): number | null {
  const k = /^(\d+(?:[.,]\d+)?)k$/i.exec(token)
  if (k) return Number(k[1]!.replace(',', '.')) * 1000
  return parseReceiptNumber(token)
}

const NUMBER = /\d[\d.,']*\d|\d/

export function parseQuickEntry(input: string): QuickEntry {
  const raw = input.trim()
  // Split glued tokens: "20aed" → "20 aed", "$20" → "$ 20", "aed20" → "aed 20" (keep "1.5k" whole).
  const spaced = raw
    .replace(/(\d)(?!k\b)([^\d\s.,'])/gi, '$1 $2')
    .replace(/([^\d\s.,'])(\d)/g, '$1 $2')
  const words = spaced.split(/\s+/).filter(Boolean)

  let amount: number | null = null
  let amountIndex = -1
  // The last number is the price ("2 coffees 30" → 30); a quantity comes first.
  for (let i = words.length - 1; i >= 0; i--) {
    const w = words[i]!
    if (NUMBER.test(w) && /^[\d.,']+k?$/i.test(w)) {
      const v = parseAmountToken(w)
      if (v !== null) {
        amount = v
        amountIndex = i
        break
      }
    }
  }

  let currency: CurrencyCode | null = null
  const used = new Set<number>()
  if (amountIndex >= 0) used.add(amountIndex)
  // Currency right next to the amount (before or after), then anywhere.
  const near = [amountIndex + 1, amountIndex - 1].filter((i) => i >= 0 && i < words.length)
  for (const i of near) {
    const c = currencyOf(words[i]!)
    if (c) {
      currency = c
      used.add(i)
      break
    }
  }
  if (!currency) {
    words.forEach((w, i) => {
      if (!currency && w.length > 2 && currencyOf(w)) {
        currency = currencyOf(w)
        used.add(i)
      }
    })
  }
  // Typos glued to the number ("20eed"): one letter off a currency code.
  if (!currency && amountIndex >= 0) {
    const glued = new RegExp(`\\d([a-z]{3})\\b`, 'i').exec(raw)
    const word = glued?.[1]
    const i = word ? words.findIndex((w, idx) => idx > amountIndex - 1 && w.toLowerCase() === word.toLowerCase()) : -1
    const c = word ? fuzzyCode(word) : null
    if (c && i >= 0) {
      currency = c
      used.add(i)
    }
  }

  let paymentMethod: PaymentMethod | null = null
  words.forEach((w, i) => {
    if (used.has(i) || paymentMethod) return
    for (const [method, re] of PAYMENT_WORDS) {
      if (re.test(w)) {
        // "sim card", "airport transfer": a payment word only counts after the price or after "by/with/via".
        const introduced = i > 0 && /^(by|with|via|in)$/i.test(words[i - 1]!)
        if (i < amountIndex && !introduced) continue
        paymentMethod = method
        used.add(i)
        // Drop a preceding "by"/"with"/"in".
        if (i > 0 && /^(by|with|in|via)$/i.test(words[i - 1]!)) used.add(i - 1)
        return
      }
    }
  })

  const rest = words.filter((_, i) => !used.has(i)).join(' ')
  const description = tidy(rest)
  return { raw, description, amount, currency, category: guessCategory(description || raw), paymentMethod }
}

/** Short names people type in lower case but that read better in their usual spelling. */
const PROPER: Record<string, string> = {
  pc: 'PC', tv: 'TV', usb: 'USB', sim: 'SIM', esim: 'eSIM', atm: 'ATM', ps5: 'PS5', kfc: 'KFC', diy: 'DIY',
  iphone: 'iPhone', ipad: 'iPad', airpods: 'AirPods', macbook: 'MacBook', uber: 'Uber', careem: 'Careem',
}

function tidy(text: string): string {
  const t = text
    .replace(/\s+/g, ' ')
    .replace(/^[\s\-–:,.@]+|[\s\-–:,.@]+$/g, '')
    .replace(/\b(for|at|on)$/i, '')
    .trim()
  if (!t) return ''
  const words = t.split(' ').map((w) => PROPER[w.toLowerCase()] ?? w)
  const first = words[0]!
  if (!PROPER[first.toLowerCase()]) words[0] = first.charAt(0).toUpperCase() + first.slice(1)
  return words.join(' ')
}

/** "water 5, taxi 30 and coffee 18" → three entries. Splits on commas, semicolons, new lines, "+" and " and ". */
export function parseQuickEntries(input: string): QuickEntry[] {
  const hasNumber = (s: string) => /\d/.test(s)
  return input
    .split(/\n|;|\+|,(?!\d)/)
    // "and" separates items only when both sides have a price ("water 5 and taxi 30", not "fish and chips 40").
    .flatMap((part) => {
      const pieces = part.split(/\band\b/i)
      return pieces.length > 1 && pieces.every(hasNumber) ? pieces : [part]
    })
    .map((s) => s.trim())
    .filter(Boolean)
    .map(parseQuickEntry)
    .filter((e) => e.amount !== null || e.description)
}

/** Plan quick entry ("pc 1000", "museum 149 aed"): the kind is guessed from the words. */
export function planKindOf(entry: QuickEntry): PlanKind {
  return entry.category === 'entertainment' || /\b(visit|see|go to)\b/i.test(entry.raw) ? 'visit' : 'buy'
}

// --- Matching an expense to a plan ---------------------------------------------

const STOP = new Set(['the', 'and', 'for', 'with', 'box', 'new', 'some', 'from', 'buy', 'get', 'visit', 'set', 'one', 'two', 'big', 'small', 'gift'])

function tokens(text: string): string[] {
  return text
    .toLowerCase()
    .split(/[^\p{L}\p{N}]+/u)
    .map((w) => (w.length > 3 && w.endsWith('s') ? w.slice(0, -1) : w))
    .filter((w) => w.length >= 2 && !STOP.has(w))
}

/**
 * The open plan an expense most likely pays for ("Gaming PC" ↔ "pc", "perfume" ↔ "Oud perfume").
 * Plans for today are preferred over undated ones.
 */
export function matchPlan<T extends Pick<PlanItem, 'id' | 'title' | 'done' | 'plannedDate'>>(
  description: string,
  plans: T[],
  today: string,
): T | null {
  const words = tokens(description)
  if (!words.length) return null
  let best: { plan: T; score: number } | null = null
  for (const plan of plans) {
    if (plan.done) continue
    const planWords = tokens(plan.title)
    let hits = 0
    for (const pw of planWords) {
      if (words.some((w) => w === pw || (pw.length >= 4 && w.length >= 4 && (w.startsWith(pw) || pw.startsWith(w))))) hits++
    }
    if (!hits) continue
    const score = hits / Math.max(planWords.length, 1) + (plan.plannedDate === today ? 1 : 0)
    if (!best || score > best.score) best = { plan, score }
  }
  return best?.plan ?? null
}
