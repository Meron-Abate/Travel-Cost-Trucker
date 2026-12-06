export const CURRENCIES = [
  { code: 'AED', name: 'UAE Dirham', decimals: 2 },
  { code: 'ETB', name: 'Ethiopian Birr', decimals: 2 },
  { code: 'USD', name: 'US Dollar', decimals: 2 },
  { code: 'EUR', name: 'Euro', decimals: 2 },
  { code: 'SAR', name: 'Saudi Riyal', decimals: 2 },
  { code: 'GBP', name: 'British Pound', decimals: 2 },
] as const

export type CurrencyCode = (typeof CURRENCIES)[number]['code']

export const CURRENCY_CODES: CurrencyCode[] = CURRENCIES.map((c) => c.code)

export function isCurrencyCode(value: unknown): value is CurrencyCode {
  return typeof value === 'string' && (CURRENCY_CODES as string[]).includes(value)
}

export function currencyName(code: string): string {
  return CURRENCIES.find((c) => c.code === code)?.name ?? code
}

export function currencyDecimals(code?: string): number {
  return CURRENCIES.find((c) => c.code === code)?.decimals ?? 2
}
