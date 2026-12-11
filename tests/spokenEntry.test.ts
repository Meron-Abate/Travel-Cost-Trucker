import { describe, expect, it } from 'vitest'
import { normalizeSpoken } from '@/services/spokenEntry'
import { parseQuickEntries } from '@/services/quickEntry'

describe('normalizeSpoken', () => {
  it.each([
    ['mentos 20 dirhams', 'mentos 20 dirhams'],
    ['mentos twenty dirhams', 'mentos 20 dirhams'],
    ['Taxi thirty-five AED', 'taxi 35 aed'],
    ['coffee four point five dollars', 'coffee 4.5 dollars'],
    ['hotel two hundred and fifty', 'hotel 250'],
    ['laptop one thousand two hundred', 'laptop 1200'],
    ['laptop 1.5 thousand', 'laptop 1500'],
    ['phone a thousand dollars', 'phone 1000 dollars'],
    ['tour twenty 5', 'tour 25'],
    ['juice 20 a e d', 'juice 20 aed'],
  ])('reads numbers: %s', (said, expected) => {
    expect(normalizeSpoken(said)).toBe(expected)
  })

  it.each([
    ['I bought mentos for 20 dirhams', 'mentos for 20 dirhams'],
    ['I just paid for a taxi 35', 'taxi 35'],
    ['okay so I spent 40 on lunch', '40 on lunch'],
    ['I got some water five', 'water 5'],
  ])('drops lead-ins: %s', (said, expected) => {
    expect(normalizeSpoken(said)).toBe(expected)
  })

  it.each([
    ['water 5 taxi 30', 'water 5, taxi 30'],
    ['water five and taxi thirty', 'water 5, taxi 30'],
    ['coffee 18 then taxi 35 dirhams by card', 'coffee 18, taxi 35 dirhams by card'],
    ['taxi 30 dirhams card coffee 12 cash', 'taxi 30 dirhams card, coffee 12 cash'],
    ['I bought water for 5 and then a sim card for 55', 'water for 5, sim card for 55'],
  ])('splits items: %s', (said, expected) => {
    expect(normalizeSpoken(said)).toBe(expected)
  })

  it('keeps a quantity with its item', () => {
    expect(normalizeSpoken('two coffees thirty')).toBe('2 coffees 30')
    expect(normalizeSpoken('fish and chips forty')).toBe('fish and chips 40')
  })

  it('keeps words after the last price with that item', () => {
    expect(normalizeSpoken('perfume 200 for my mom')).toBe('perfume 200 for my mom')
  })
})

describe('speech → expenses', () => {
  const run = (said: string) =>
    parseQuickEntries(normalizeSpoken(said)).map((e) => [e.description, e.amount, e.currency, e.category, e.paymentMethod])

  it('one item', () => {
    expect(run('I bought mentos for twenty dirhams')).toEqual([['Mentos', 20, 'AED', 'food', null]])
  })

  it('several items with payment', () => {
    expect(run('taxi thirty five dirhams by card then coffee eighteen')).toEqual([
      ['Taxi', 35, 'AED', 'transport', 'card'],
      ['Coffee', 18, null, 'food', null],
    ])
  })

  it('big amounts', () => {
    expect(run('pc one thousand two hundred dollars')).toEqual([['PC', 1200, 'USD', 'shopping', null]])
  })

  it('no price heard', () => {
    expect(run('I bought mentos')).toEqual([['Mentos', null, null, 'food', null]])
  })
})
