import type { Expense, ExpenseInput } from '@/types'
import { convertAmount } from './conversion'
import { createId } from './id'
import { normalizeRate, roundMoney } from './money'

export interface ValidationResult {
  ok: boolean
  errors: Partial<Record<'amount' | 'rate' | 'dateTime' | 'description', string>>
}

export function validateExpenseInput(input: ExpenseInput): ValidationResult {
  const errors: ValidationResult['errors'] = {}
  if (!Number.isFinite(input.amount) || input.amount <= 0) errors.amount = 'Enter an amount greater than zero.'
  if (!Number.isFinite(input.rate) || input.rate <= 0) errors.rate = 'Enter an exchange rate greater than zero.'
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
  const rate = input.currency === input.convertedCurrency ? 1 : normalizeRate(input.rate)
  return {
    ...input,
    description: input.description.trim(),
    notes: input.notes.trim(),
    amount,
    rate,
    rateSource: input.currency === input.convertedCurrency ? 'same' : input.rateSource,
    convertedAmount: convertAmount(amount, rate, input.convertedCurrency),
    id: existing?.id ?? createId(),
    createdAt: existing?.createdAt ?? now,
    updatedAt: now,
  }
}
