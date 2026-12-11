import { describe, expect, it } from 'vitest'
import { detectCurrency, numbersInLine, parseReceiptNumber, parseReceiptText } from '@/services/receiptParser'

describe('parseReceiptNumber', () => {
  it.each([
    ['48.00', 48],
    ['48,00', 48],
    ['1,234.50', 1234.5],
    ['1.234,50', 1234.5],
    ["1'234.50", 1234.5],
    ['12.5', 12.5],
    ['1234', 1234],
    ['1,234', 1234],
    ['12.500', 12500],
  ])('%s → %d', (raw, expected) => {
    expect(parseReceiptNumber(raw)).toBe(expected)
  })

  it('rejects things that are not money', () => {
    expect(parseReceiptNumber('0')).toBeNull()
    expect(parseReceiptNumber('12.3456')).toBeNull()
    expect(parseReceiptNumber('1,23,4')).toBeNull()
  })
})

describe('numbersInLine', () => {
  it('ignores dates, times, percentages and long IDs', () => {
    const line = '11/12/2026 14:35 VAT 5% TRN 100234567800003 12.50'
    expect(numbersInLine(line).map((n) => n.value)).toEqual([12.5])
  })

  it('fixes common OCR letter/digit confusions', () => {
    expect(numbersInLine('TOTAL 1O5.OO').map((n) => n.value)).toEqual([105])
  })
})

describe('detectCurrency', () => {
  it('finds supported currencies by code, symbol or word', () => {
    expect(detectCurrency('TOTAL AED 48.00')).toBe('AED')
    expect(detectCurrency('Total Dhs 48.00')).toBe('AED')
    expect(detectCurrency('Summe 12,50 €')).toBe('EUR')
    expect(detectCurrency('Total £9.99')).toBe('GBP')
    expect(detectCurrency('TOTAL SR 30.00')).toBe('SAR')
    expect(detectCurrency('Total Birr 450.00')).toBe('ETB')
    expect(detectCurrency('Total $12.00')).toBe('USD')
    expect(detectCurrency('Total 12.00')).toBeNull()
  })
})

describe('parseReceiptText', () => {
  it('picks the grand total over subtotal, VAT, cash and change', () => {
    const text = `
      CAFE AL SAFA
      Dubai Marina
      11/12/2026 09:41
      2 x Karak tea      10.00
      1 x Chicken wrap   23.00
      Subtotal           33.00
      VAT 5%              1.65
      TOTAL AED          34.65
      CASH               50.00
      CHANGE             15.35
    `
    const g = parseReceiptText(text)
    expect(g.amount).toBe(34.65)
    expect(g.currency).toBe('AED')
    expect(g.confidence).toBe('high')
    expect(g.merchant).toBe('CAFE AL SAFA')
    expect(g.candidates).toContain(50)
  })

  it('reads the amount from the next line when the label stands alone', () => {
    const g = parseReceiptText('Shop\nAmount due\n128.40\nThank you')
    expect(g.amount).toBe(128.4)
    expect(g.confidence).toBe('high')
  })

  it('handles European formatting', () => {
    const g = parseReceiptText('BÄCKEREI\nZwischensumme 10,00\nGESAMT EUR 1.234,50\nBAR 1.300,00')
    expect(g.amount).toBe(1234.5)
    expect(g.currency).toBe('EUR')
  })

  it('treats "Total incl. VAT" as the total, not as a tax line', () => {
    const g = parseReceiptText('Net 40.00\nVAT 2.00\nTotal (incl VAT) 42.00')
    expect(g.amount).toBe(42)
  })

  it('uses the right-most number, not the item count, on a total line', () => {
    expect(parseReceiptText('TOTAL 3 125.00').amount).toBe(125)
  })

  it('falls back to the largest money-looking amount with low confidence', () => {
    const g = parseReceiptText('Mini Market\nWater 2.50\nBread 6.00\nDates 18.75')
    expect(g.amount).toBe(18.75)
    expect(g.confidence).toBe('low')
  })

  it('returns no amount for unreadable text', () => {
    const g = parseReceiptText('~~ ## ..')
    expect(g.amount).toBeNull()
    expect(g.confidence).toBe('none')
  })
})
