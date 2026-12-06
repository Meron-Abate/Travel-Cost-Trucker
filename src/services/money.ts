import { currencyDecimals } from '@/constants/currencies'

/**
 * Round half away from zero to `decimals` places. `toPrecision(15)` removes binary
 * float noise first, so 1.005 rounds to 1.01 rather than 1.00.
 */
export function roundTo(value: number, decimals = 2): number {
  if (!Number.isFinite(value)) return 0
  const factor = 10 ** decimals
  const shifted = Number((Math.abs(value) * factor).toPrecision(15))
  const rounded = (Math.sign(value) * Math.round(shifted)) / factor
  return rounded === 0 ? 0 : rounded
}

export function roundMoney(value: number, currency?: string): number {
  return roundTo(value, currencyDecimals(currency))
}

/** Rates are stored with 10 significant digits: enough precision, no float noise. */
export function normalizeRate(rate: number): number {
  return Number(rate.toPrecision(10))
}

/** Sum money values without accumulating float error. */
export function sumMoney(values: number[], currency?: string): number {
  const decimals = currencyDecimals(currency)
  const factor = 10 ** decimals
  const cents = values.reduce((acc, v) => acc + Math.round(Number((v * factor).toPrecision(15))), 0)
  return cents / factor
}

/** Parse user input such as "1,234.50". Returns null for anything that isn't a non-negative number. */
export function parseAmount(input: string | number | null | undefined): number | null {
  if (input === null || input === undefined) return null
  if (typeof input === 'number') return Number.isFinite(input) && input >= 0 ? input : null
  const cleaned = input.replace(/[\s,]/g, '')
  if (cleaned === '' || !/^\d*\.?\d*$/.test(cleaned) || cleaned === '.') return null
  const value = Number(cleaned)
  return Number.isFinite(value) ? value : null
}

const formatterCache = new Map<string, Intl.NumberFormat>()
function formatter(key: string, make: () => Intl.NumberFormat): Intl.NumberFormat {
  let f = formatterCache.get(key)
  if (!f) {
    f = make()
    formatterCache.set(key, f)
  }
  return f
}

export function formatNumber(value: number, decimals = 2): string {
  return formatter(`n${decimals}`, () =>
    new Intl.NumberFormat('en-US', { minimumFractionDigits: decimals, maximumFractionDigits: decimals }),
  ).format(value)
}

/** "AED 1,234.50" — code first, which reads unambiguously across currencies. */
export function formatMoney(value: number, currency: string, opts: { compact?: boolean } = {}): string {
  const decimals = currencyDecimals(currency)
  if (opts.compact && Math.abs(value) >= 10000) {
    const n = formatter('compact', () =>
      new Intl.NumberFormat('en-US', { notation: 'compact', maximumFractionDigits: 1 }),
    ).format(value)
    return `${currency} ${n}`
  }
  return `${currency} ${formatNumber(value, decimals)}`
}

export function formatCompactNumber(value: number): string {
  return formatter('compact0', () =>
    new Intl.NumberFormat('en-US', { notation: 'compact', maximumFractionDigits: 1 }),
  ).format(value)
}

/** Rates >= 1 get 4 decimals; small rates keep 5 significant digits (e.g. 0.0069832). */
export function formatRate(rate: number | null | undefined): string {
  if (rate === null || rate === undefined || !Number.isFinite(rate)) return '—'
  if (Math.abs(rate) >= 1) {
    return formatter('rate', () =>
      new Intl.NumberFormat('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 4 }),
    ).format(rate)
  }
  return formatter('rateSmall', () =>
    new Intl.NumberFormat('en-US', { maximumSignificantDigits: 5 }),
  ).format(rate)
}

export function formatPercent(ratio: number, decimals = 0): string {
  return `${formatNumber(ratio * 100, decimals)}%`
}
