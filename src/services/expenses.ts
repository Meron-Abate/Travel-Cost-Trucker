import type { Expense, ExpenseInput, OnlineRateSnapshot } from '@/types'
import { convertAmount, onlineCrossRate } from './conversion'
import { createId } from './id'
import { normalizeRate, roundMoney } from './money'

export interface ValidationResult {
  ok: boolean
  errors: Partial<Record<'amount' | 'rate' | 'dateTime' | 'description', string>>
}

export function validateExpenseInput(input: ExpenseInput): ValidationResult {
  const errors: ValidationResult['errors'] = {}
  if (!Number.isFinite(input.amount) || input.amount <= 0) errors.amount = 'Enter an amount greater than zero.'
  // An offline expense may wait for its rate (rate 0) until the device is back online.
  const waitingForRate = isPending(input) && input.rate === 0
  if (!waitingForRate && (!Number.isFinite(input.rate) || input.rate <= 0)) errors.rate = 'Enter an exchange rate greater than zero.'
  if (input.currency === input.convertedCurrency && input.rate !== 1) errors.rate = 'Same-currency rate must be 1.'
  if (!/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}$/.test(input.dateTime)) errors.dateTime = 'Choose a valid date and time.'
  if (!input.description.trim()) errors.description = 'Add a short description.'
  return { ok: Object.keys(errors).length === 0, errors }
}

/**
 * Build the stored record. The converted amount is always derived from the
 * amount and the rate captured on this record — never from current rates.
 */
export function buildExpense(input: ExpenseInput, existing?: Expense): Expense {
  const now = new Date().toISOString()
  const amount = roundMoney(input.amount, input.currency)
  const same = input.currency === input.convertedCurrency
  const rate = same ? 1 : input.rate > 0 ? normalizeRate(input.rate) : 0
  return {
    ...input,
    ratePending: isPending(input),
    description: input.description.trim(),
    notes: input.notes.trim(),
    amount,
    rate,
    rateSource: same ? 'same' : input.rateSource,
    convertedAmount: convertAmount(amount, rate, input.convertedCurrency),
    id: existing?.id ?? createId(),
    createdAt: existing?.createdAt ?? now,
    updatedAt: now,
  }
}

/** Only a real conversion can wait for an online rate. */
function isPending(input: Pick<ExpenseInput, 'ratePending' | 'currency' | 'convertedCurrency'>): boolean {
  return !!input.ratePending && input.currency !== input.convertedCurrency
}

/**
 * Re-convert an expense that was saved offline with the live online rate.
 * Returns null when the snapshot has no rate for its currencies.
 */
export function settlePendingExpense(expense: Expense, snapshot: OnlineRateSnapshot): Expense | null {
  if (!expense.ratePending) return null
  const rate = onlineCrossRate(snapshot, expense.currency, expense.convertedCurrency)
  if (rate === null) return null
  const { id: _id, createdAt: _c, updatedAt: _u, convertedAmount: _a, ...input } = expense
  return buildExpense(
    { ...input, rate, rateSource: 'online', rateAsOf: snapshot.providerUpdatedAt, ratePending: false },
    expense,
  )
}
