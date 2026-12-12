import type { CurrencyCode } from '@/constants/currencies'

export type { CurrencyCode }

export type TripStatus = 'upcoming' | 'active' | 'completed'
/** 'auto' derives the status from the trip dates every time it is read. */
export type TripStatusSetting = 'auto' | TripStatus

export interface Trip {
  id: string
  name: string
  destination: string
  /** YYYY-MM-DD, local calendar date */
  startDate: string
  /** YYYY-MM-DD, local calendar date */
  endDate: string
  budget: number
  /**
   * Budget currency — usually the traveller's home currency (e.g. ETB). Every expense
   * is converted into it when recorded, so totals are always exact in this currency.
   */
  currency: CurrencyCode
  /** Currency spent at the destination (e.g. AED). The dashboard can show figures in it. */
  localCurrency: CurrencyCode
  status: TripStatusSetting
  isSample: boolean
  createdAt: string
  updatedAt: string
}

export type TripInput = Omit<Trip, 'id' | 'createdAt' | 'updatedAt'>

export type ExpenseCategory =
  | 'food'
  | 'transport'
  | 'accommodation'
  | 'shopping'
  | 'entertainment'
  | 'flights'
  | 'connectivity'
  | 'other'

export type PaymentMethod = 'cash' | 'card' | 'bank_transfer' | 'other'

/** Where the rate stored on an expense came from. 'same' = no conversion needed. */
export type RateSource = 'online' | 'custom' | 'same'

/** Which rate source the user wants applied to a conversion. */
export type RateChoice = 'online' | 'custom'

/**
 * An expense is an immutable financial record: the rate and converted amount are
 * captured when it is saved and are never recalculated from current rates.
 */
export interface Expense {
  id: string
  tripId: string
  description: string
  /** Original amount, in `currency`. */
  amount: number
  currency: CurrencyCode
  category: ExpenseCategory
  /** YYYY-MM-DDTHH:mm, local time */
  dateTime: string
  paymentMethod: PaymentMethod
  /** 1 unit of `currency` = `rate` units of `convertedCurrency`. */
  rate: number
  rateSource: RateSource
  /** When the applied rate was published / entered (ISO), if known. */
  rateAsOf: string | null
  convertedAmount: number
  convertedCurrency: CurrencyCode
  notes: string
  /**
   * Saved while offline without a confirmed online rate. The amount was converted with the
   * last saved online rate (or not at all, `rate` 0, if there was none) and is re-converted
   * with the live online rate as soon as the device is back online.
   */
  ratePending?: boolean
  /** A receipt photo is stored for this expense (the `receipts` store, keyed by expense id). */
  hasReceipt?: boolean
  /** The plan item this expense paid for (ticked off automatically when matched). */
  planId?: string
  isSample: boolean
  createdAt: string
  updatedAt: string
}

/** Receipt photo kept on the device next to its expense. */
export interface ReceiptPhoto {
  /** Same as the expense id. */
  id: string
  tripId: string
  blob: Blob
  createdAt: string
}

export type ExpenseInput = Omit<Expense, 'id' | 'createdAt' | 'updatedAt' | 'convertedAmount'>

export interface OnlineRateSnapshot {
  id: 'latest'
  /** Rates are quoted as units of currency per 1 unit of base. */
  base: string
  rates: Record<string, number>
  provider: string
  /** When the provider published these rates (ISO). */
  providerUpdatedAt: string
  /** When this app successfully downloaded them (ISO). */
  fetchedAt: string
}

export interface CustomRate {
  /** `${from}-${to}` */
  id: string
  from: CurrencyCode
  to: CurrencyCode
  /** 1 `from` = `rate` `to` */
  rate: number
  createdAt: string
  updatedAt: string
}

export interface CurrencyPair {
  from: CurrencyCode
  to: CurrencyCode
}

/** 'home' = budget currency, 'local' = destination currency, or any specific currency code. */
export type DashboardCurrencyMode = 'home' | 'local' | CurrencyCode

export interface Settings {
  id: 'app'
  currentTripId: string | null
  preferredRateSource: RateChoice
  equivalentCurrencies: CurrencyCode[]
  /** Show dashboard figures in the budget (home) currency, the destination's local currency, or US dollars. */
  dashboardCurrency: DashboardCurrencyMode
  /** Budget coach: on-device spending advice on the dashboard and after adding expenses. */
  coach: boolean
  /** Night (dark, default) or Bright (light) appearance. */
  appearance: 'night' | 'bright'
  /** First name for the dashboard greeting; empty for none. */
  displayName: string
  favoritePairs: CurrencyPair[]
  converter: { from: CurrencyCode; to: CurrencyCode; amount: string; source: RateChoice }
  /** Guided tours: shown the first time each page opens, unless turned off. `seen` lists finished tours. */
  tours: { enabled: boolean; seen: string[] }
}

export interface ExpenseFilterState {
  search: string
  category: ExpenseCategory | ''
  paymentMethod: PaymentMethod | ''
  currency: CurrencyCode | ''
  from: string
  to: string
}

export type PlanKind = 'buy' | 'visit'
export type PlanPriority = 'must' | 'should' | 'nice'

/** A checklist item: something to buy or a place to visit / thing to do on the trip. */
export interface PlanItem {
  id: string
  tripId: string
  title: string
  kind: PlanKind
  priority: PlanPriority
  done: boolean
  doneAt: string | null
  /** Optional estimate, usually in the destination's currency. */
  estimate: number | null
  estimateCurrency: CurrencyCode | null
  /** Optional YYYY-MM-DD the user plans to do it. */
  plannedDate: string | null
  notes: string
  isSample: boolean
  createdAt: string
  updatedAt: string
}

export type PlanInput = Omit<PlanItem, 'id' | 'createdAt' | 'updatedAt' | 'done' | 'doneAt'>

/** Data handed from the converter (or elsewhere) to a new expense form. */
export interface ExpenseDraft {
  amount?: number
  currency?: CurrencyCode
  rateChoice?: RateChoice
  description?: string
  category?: ExpenseCategory
  paymentMethod?: PaymentMethod
}
