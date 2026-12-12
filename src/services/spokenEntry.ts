/**
 * Turns what a person said ("I bought mentos for twenty dirhams then a taxi thirty five")
 * into the one-line quick-add format ("mentos 20 dirhams, taxi 35"), which quickEntry parses.
 * Pure and offline; speech recognition itself lives in useVoiceInput.
 */

const UNITS: Record<string, number> = {
  zero: 0, one: 1, two: 2, three: 3, four: 4, five: 5, six: 6, seven: 7, eight: 8, nine: 9,
  ten: 10, eleven: 11, twelve: 12, thirteen: 13, fourteen: 14, fifteen: 15, sixteen: 16,
  seventeen: 17, eighteen: 18, nineteen: 19,
}
const TENS: Record<string, number> = {
  twenty: 20, thirty: 30, forty: 40, fourty: 40, fifty: 50, sixty: 60, seventy: 70, eighty: 80, ninety: 90,
}
const SCALES: Record<string, number> = { hundred: 100, thousand: 1000, k: 1000, grand: 1000, million: 1_000_000 }

const isNumberWord = (w: string) => w in UNITS || w in TENS || w in SCALES
const isDigits = (w: string) => /^\d+(?:[.,]\d+)?$/.test(w)

/**
 * Reads a run of number words starting at `start`: "two hundred and fifty" → 250,
 * "one point five" → 1.5, "1.5 thousand" → 1500, "twenty 5" → 25.
 * Returns null when no number starts there.
 */
function readNumber(words: string[], start: number): { value: number; end: number } | null {
  let total = 0
  let current = 0
  let i = start
  let seen = false
  let fromDigits = false
  // Digits from the recognizer can start a spoken number too: "1.5 thousand".
  if (isDigits(words[i]!)) {
    current = Number(words[i]!.replace(',', '.'))
    seen = fromDigits = true
    i++
  }
  for (; i < words.length; i++) {
    const w = words[i]!
    const lastTwo = current % 100
    if (w === 'and' && seen && !fromDigits && (words[i + 1]! in UNITS || words[i + 1]! in TENS)) continue
    if (w === 'a' && !seen && (words[i + 1] === 'hundred' || words[i + 1] === 'thousand')) {
      current = 1
      seen = true
    } else if (w in UNITS && !fromDigits) {
      // "twenty five", "two hundred five"; "five five" is two numbers.
      const unit = UNITS[w]!
      const fits = !seen || lastTwo === 0 || (unit < 10 && lastTwo >= 20 && lastTwo % 10 === 0)
      if (!fits) break
      current += unit
      seen = true
    } else if (w in TENS && !fromDigits) {
      if (seen && lastTwo !== 0) break
      current += TENS[w]!
      seen = true
    } else if (w in SCALES && seen) {
      const scale = SCALES[w]!
      if (scale === 100) current = (current || 1) * 100
      else {
        total += (current || 1) * scale
        current = 0
      }
      fromDigits = false
    } else if (/^\d$/.test(w) && seen && !fromDigits && lastTwo >= 20 && lastTwo % 10 === 0) {
      current += Number(w) // "twenty 5": recognizers sometimes mix
    } else break
  }
  if (!seen) return null
  let value = total + current
  // Decimals: "one point five", "4 point 50".
  if (words[i] === 'point' && i + 1 < words.length) {
    const digits: string[] = []
    let j = i + 1
    for (; j < words.length; j++) {
      const w = words[j]!
      if (w in UNITS && UNITS[w]! < 10) digits.push(String(UNITS[w]))
      else if (/^\d+$/.test(w)) digits.push(w)
      else if (w in TENS && !digits.length) digits.push(String(TENS[w]))
      else break
    }
    if (digits.length) {
      value = Number(`${value}.${digits.join('')}`)
      i = j
    }
  }
  return { value, end: i }
}

/** Currency words as speech models often mishear them ("daramps", "durams" → dirhams). */
const SOUNDS_LIKE: [string, string, number][] = [
  ['dirhams', 'dirhams', 3],
  ['dirham', 'dirhams', 2],
  ['dollars', 'dollars', 2],
  ['riyals', 'riyals', 2],
  ['pounds', 'pounds', 1],
  ['euros', 'euros', 1],
]

function editDistance(a: string, b: string): number {
  const row = Array.from({ length: b.length + 1 }, (_, i) => i)
  for (let i = 1; i <= a.length; i++) {
    let prev = row[0]!
    row[0] = i
    for (let j = 1; j <= b.length; j++) {
      const cur = row[j]!
      row[j] = Math.min(row[j]! + 1, row[j - 1]! + 1, prev + (a[i - 1] === b[j - 1] ? 0 : 1))
      prev = cur
    }
  }
  return row[b.length]!
}

/** Only for the word right after a price; same first letter and close in spelling. */
export function soundsLikeCurrency(word: string): string | null {
  if (word.length < 4 || CURRENCY_AFTER.test(word)) return null
  for (const [target, replacement, maxEdits] of SOUNDS_LIKE) {
    if (word[0] === target[0] && editDistance(word, target) <= maxEdits) return replacement
  }
  return null
}

/** Opening phrases people say before the item: "I bought", "I just paid for", "spent". */
const LEAD_IN = /^(?:(?:ok(?:ay)?|so|um+|uh+|and)\s+)*(?:i\s+)?(?:just\s+)?(?:bought|buy|paid(?:\s+for)?|pay(?:\s+for)?|spent(?:\s+on)?|got|had|purchased|add(?:ed)?)\s+(?:a\s+|an\s+|some\s+|the\s+)?/i
/** Words between items: "then", "also", "after that", "plus". */
const BETWEEN = /\b(?:and then|then|after that|also|plus|next)\b/gi

const CURRENCY_AFTER = /^(aed|dhs?|dirhams?|usd|dollars?|bucks?|eur|euros?|gbp|pounds?|quid|sar|riyals?|rials?|etb|birr|cents?)$/i
const PAYMENT_AFTER = /^(cash|card|visa|mastercard|debit|credit|transfer|telebirr)$/i
/** A number before one of these is a quantity, not a price: "hotel 3 nights 900", "sim 10 gb 50". */
const QUANTITY_UNIT =
  /^(nights?|days?|weeks?|months?|hours?|hrs?|minutes?|mins?|people|persons?|pax|adults?|kids?|child(?:ren)?|tickets?|pieces?|pcs|items?|units?|rooms?|beds?|seats?|kg|kilos?|grams?|g|lbs?|litres?|liters?|l|ml|bottles?|cans?|cups?|packs?|boxes?|bags?|pairs?|courses?|gb|mb|km|miles?|times|x)$/i
const PAYMENT_LEAD = /^(by|with|via|in|on|using|paid)$/i

/**
 * "I bought mentos for twenty dirhams then taxi thirty five by card"
 * → "mentos for 20 dirhams, taxi 35 by card"
 */
export function normalizeSpoken(transcript: string): string {
  const cleaned = transcript
    .toLowerCase()
    // Recognizers add punctuation ("Mentos, 20 dirhams. Taxi, $1,200."): items are split by price
    // instead, so drop it, keeping decimals and thousands.
    .replace(/(\d),(?=\d{3}(?!\d))/g, '$1')
    .replace(/([$€£])\s?(\d)/g, '$1 $2')
    .replace(/[.,;:!?"“”]+(?!\d)/g, ' ')
    .replace(/(\p{L})-(\p{L})/gu, '$1 $2') // "twenty-five"
    .replace(/\ba\s+e\s+d\b/g, 'aed') // spelled-out codes
    .replace(/\bu\s+s\s+d\b/g, 'usd')
    .replace(/\be\s+t\s+b\b/g, 'etb')
    .replace(BETWEEN, ' , ')
    .replace(/\s+/g, ' ')
    .trim()

  // Number words → digits.
  const words = cleaned.split(' ').filter(Boolean)
  const out: string[] = []
  for (let i = 0; i < words.length; ) {
    const raw = words[i]!
    const bare = raw.replace(/[.,]$/, '')
    const trailing = raw.slice(bare.length)
    const startsNumber =
      isNumberWord(bare) || isDigits(bare) || (bare === 'a' && /^(hundred|thousand)$/.test(words[i + 1] ?? ''))
    // "one coffee 5" becomes "1 coffee 5": quickEntry treats the last number as the price.
    const r = startsNumber && !trailing ? readNumber(words, i) : null
    if (r && r.end > i) {
      out.push(String(r.value))
      i = r.end
    } else if (startsNumber && trailing) {
      const v = isDigits(bare) ? bare : String(readNumber([bare], 0)?.value ?? bare)
      out.push(v + trailing)
      i++
    } else {
      out.push(raw)
      i++
    }
  }

  // Misheard currency right after a price: "20 daramps" → "20 dirhams".
  for (let i = 1; i < out.length; i++) {
    if (/^\d/.test(out[i - 1]!)) out[i] = soundsLikeCurrency(out[i]!) ?? out[i]!
  }

  // Split into items: after "<words> <price> [currency] [by card]" another item may start without a pause.
  const items: string[] = []
  let currentItem: string[] = []
  const flush = () => {
    const t = currentItem.join(' ').replace(/^[\s,]+|[\s,]+$/g, '').trim()
    if (t) items.push(t)
    currentItem = []
  }
  for (let i = 0; i < out.length; i++) {
    const w = out[i]!
    if (w === ',') {
      flush()
      continue
    }
    if (w.endsWith(',')) {
      currentItem.push(w.slice(0, -1))
      flush()
      continue
    }
    currentItem.push(w)
    const isPrice = /^\d+(?:\.\d+)?$/.test(w)
    const hasWordsBefore = currentItem.slice(0, -1).some((x) => /\p{L}/u.test(x))
    const isQuantity = QUANTITY_UNIT.test(out[i + 1] ?? '')
    if (!isPrice || !hasWordsBefore || isQuantity) continue
    // Take a currency and a payment method that follow the price.
    let j = i + 1
    if (j < out.length && CURRENCY_AFTER.test(out[j]!)) currentItem.push(out[j++]!)
    if (j + 1 < out.length && PAYMENT_LEAD.test(out[j]!) && PAYMENT_AFTER.test(out[j + 1]!)) {
      currentItem.push(out[j]!, out[j + 1]!)
      j += 2
    } else if (j < out.length && PAYMENT_AFTER.test(out[j]!)) currentItem.push(out[j++]!)
    // Only split when another price is coming later; otherwise keep trailing words with this item.
    const rest = out.slice(j)
    const anotherPrice = rest.some((x, k) => /^\d/.test(x) && rest.slice(0, k).some((y) => /\p{L}/u.test(y)))
    i = j - 1
    if (anotherPrice) {
      // "and" between two priced items is just a joiner.
      if (out[j] === 'and') i = j
      flush()
    }
  }
  flush()

  return items
    .map((item) => item.replace(LEAD_IN, '').replace(/^(?:and|a|an)\s+/i, '').replace(/\s+(?:and|please)$/i, '').trim())
    .filter(Boolean)
    .join(', ')
}
