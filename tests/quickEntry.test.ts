import { describe, expect, it } from 'vitest'
import { guessCategory, matchPlan, parseQuickEntries, parseQuickEntry, planKindOf } from '@/services/quickEntry'

const pick = (text: string) => {
  const e = parseQuickEntry(text)
  return { description: e.description, amount: e.amount, currency: e.currency, category: e.category, paymentMethod: e.paymentMethod }
}

describe('parseQuickEntry', () => {
  it.each([
    ['mentos 20 aed', 'Mentos', 20, 'AED', 'food'],
    ['mentos 20aed', 'Mentos', 20, 'AED', 'food'],
    ['mentos 20eed', 'Mentos', 20, 'AED', 'food'], // typo, one letter off
    ['20 aed mentos', 'Mentos', 20, 'AED', 'food'],
    ['taxi 35 dirhams', 'Taxi', 35, 'AED', 'transport'],
    ['Taxi to Dubai Mall 45dh', 'Taxi to Dubai Mall', 45, 'AED', 'transport'],
    ['coffee $4.50', 'Coffee', 4.5, 'USD', 'food'],
    ['sim card 55 aed', 'SIM card', 55, 'AED', 'connectivity'],
    ['museum ticket 149', 'Museum ticket', 149, null, 'entertainment'],
    ['pc 1,200', 'PC', 1200, null, 'shopping'],
    ['new iphone 3999 aed', 'New iPhone', 3999, 'AED', 'shopping'],
    ['laptop 1.5k birr', 'Laptop', 1500, 'ETB', 'shopping'],
    ['2 coffees 30', '2 coffees', 30, null, 'food'],
    ['shawarma 12,50 €', 'Shawarma', 12.5, 'EUR', 'food'],
    ['hotel 450 sar', 'Hotel', 450, 'SAR', 'accommodation'],
  ])('%s', (text, description, amount, currency, category) => {
    expect(pick(text)).toMatchObject({ description, amount, currency, category })
  })

  it('reads the payment method and removes it from the description', () => {
    expect(pick('perfume 300 aed by card')).toMatchObject({ description: 'Perfume', amount: 300, paymentMethod: 'card' })
    expect(pick('water 3 cash')).toMatchObject({ description: 'Water', paymentMethod: 'cash' })
  })

  it('does not take an airport transfer for a bank transfer', () => {
    expect(pick('airport transfer 120')).toMatchObject({ description: 'Airport transfer', paymentMethod: null, category: 'transport' })
  })

  it('keeps a description without an amount, and an amount without a description', () => {
    expect(pick('souvenirs')).toMatchObject({ description: 'Souvenirs', amount: null, category: 'shopping' })
    expect(pick('25 aed')).toMatchObject({ description: '', amount: 25, currency: 'AED', category: null })
  })
})

describe('parseQuickEntries', () => {
  it('splits several items in one line', () => {
    const list = parseQuickEntries('water 5, taxi 30 and coffee 18 aed; gum 2')
    expect(list.map((e) => [e.description, e.amount])).toEqual([
      ['Water', 5],
      ['Taxi', 30],
      ['Coffee', 18],
      ['Gum', 2],
    ])
  })

  it('does not split a thousands comma', () => {
    expect(parseQuickEntries('phone 1,299 aed').map((e) => e.amount)).toEqual([1299])
  })

  it('does not split "and" inside a description without a price after it', () => {
    expect(parseQuickEntries('fish and chips 40').map((e) => e.description)).toEqual(['Fish and chips'])
  })
})

describe('guessCategory', () => {
  it('prefers the specific word', () => {
    expect(guessCategory('water park')).toBe('entertainment')
    expect(guessCategory('parking')).toBe('transport')
    expect(guessCategory('random thing')).toBeNull()
  })
})

describe('planKindOf', () => {
  it('treats attractions as visits and the rest as buys', () => {
    expect(planKindOf(parseQuickEntry('museum 149'))).toBe('visit')
    expect(planKindOf(parseQuickEntry('pc 1000'))).toBe('buy')
  })
})

describe('matchPlan', () => {
  const today = '2026-12-11'
  const plans = [
    { id: 'pc', title: 'Gaming PC', done: false, plannedDate: today },
    { id: 'perfume', title: 'Oud perfume', done: false, plannedDate: null },
    { id: 'dates', title: 'Dates & sweets box', done: false, plannedDate: null },
    { id: 'old', title: 'Phone case', done: true, plannedDate: today },
  ]
  it.each([
    ['PC', 'pc'],
    ['new gaming pc', 'pc'],
    ['Perfumes', 'perfume'],
    ['dates', 'dates'],
  ])('%s → %s', (description, id) => {
    expect(matchPlan(description, plans, today)?.id).toBe(id)
  })
  it('ignores done plans and unrelated expenses', () => {
    expect(matchPlan('phone case', plans, today)).toBeNull()
    expect(matchPlan('Mentos', plans, today)).toBeNull()
  })
})
