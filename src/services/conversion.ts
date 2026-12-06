import type { CurrencyCode, CustomRate, OnlineRateSnapshot, RateChoice, RateSource } from '@/types'
import { normalizeRate, roundMoney } from './money'

export function pairKey(from: string, to: string): string {
  return `${from}-${to}`
}

/**
 * Cross rate from an online snapshot quoted against a single base:
 * 1 `from` = (rates[to] / rates[from]) `to`.
 */
export function onlineCrossRate(snapshot: OnlineRateSnapshot | null, from: string, to: string): number | null {
  if (from === to) return 1
  if (!snapshot) return null
  const fromPerBase = from === snapshot.base ? 1 : snapshot.rates[from]
  const toPerBase = to === snapshot.base ? 1 : snapshot.rates[to]
  if (!fromPerBase || !toPerBase || fromPerBase <= 0 || toPerBase <= 0) return null
  return normalizeRate(toPerBase / fromPerBase)
}

export interface CustomRateMatch {
  rate: number
  record: CustomRate
  /** True when the rate was derived from the reverse pair (1 / rate). */
  inverted: boolean
}

/** A direct custom rate always wins over one derived from the reverse pair. */
export function findCustomRate(rates: CustomRate[], from: string, to: string): CustomRateMatch | null {
  const direct = rates.find((r) => r.from === from && r.to === to)
  if (direct) return { rate: direct.rate, record: direct, inverted: false }
  const reverse = rates.find((r) => r.from === to && r.to === from)
  if (reverse && reverse.rate > 0) return { rate: normalizeRate(1 / reverse.rate), record: reverse, inverted: true }
  return null
}

export interface ResolvedRate {
  rate: number
  source: RateSource
  /** When this rate was published (online) or last edited (custom). */
  asOf: string | null
  inverted: boolean
}

export function resolveRate(
  choice: RateChoice,
  from: CurrencyCode,
  to: CurrencyCode,
  snapshot: OnlineRateSnapshot | null,
  customRates: CustomRate[],
): ResolvedRate | null {
  if (from === to) return { rate: 1, source: 'same', asOf: null, inverted: false }
  if (choice === 'custom') {
    const match = findCustomRate(customRates, from, to)
    return match ? { rate: match.rate, source: 'custom', asOf: match.record.updatedAt, inverted: match.inverted } : null
  }
  const rate = onlineCrossRate(snapshot, from, to)
  return rate === null || !snapshot
    ? null
    : { rate, source: 'online', asOf: snapshot.providerUpdatedAt, inverted: false }
}

/**
 * The rate used to show a trip's home-currency figures in its local currency.
 * The traveller's own custom rate wins (it's the rate they actually got);
 * the online rate is only an estimate until they set one.
 */
export function resolveTripRate(
  home: CurrencyCode,
  local: CurrencyCode,
  snapshot: OnlineRateSnapshot | null,
  customRates: CustomRate[],
): ResolvedRate | null {
  return resolveRate('custom', home, local, snapshot, customRates) ?? resolveRate('online', home, local, snapshot, customRates)
}

/** Convert and round to the target currency's minor unit. */
export function convertAmount(amount: number, rate: number, toCurrency?: string): number {
  return roundMoney(amount * rate, toCurrency)
}

/** Relative difference of a vs b, e.g. custom vs online. */
export function rateDifference(a: number, b: number): number {
  return b === 0 ? 0 : (a - b) / b
}
