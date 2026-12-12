import { describe, expect, it, vi } from 'vitest'
import { handleBody, handleMessage, TOOLS, type McpContext } from '@/mcp/server'
import type { OnlineRateSnapshot } from '@/types'

const snapshot: OnlineRateSnapshot = {
  id: 'latest',
  base: 'USD',
  rates: { USD: 1, AED: 3.6725, ETB: 160, EUR: 0.92 },
  provider: 'ExchangeRate-API',
  providerUpdatedAt: '2026-12-11T00:00:00.000Z',
  fetchedAt: '2026-12-11T01:00:00.000Z',
}

function context(): McpContext & { getRates: ReturnType<typeof vi.fn> } {
  return {
    getRates: vi.fn(async () => snapshot),
    today: () => '2026-12-11',
    appUrl: 'https://travel-ledger.example/',
  }
}

async function call(name: string, args: unknown, ctx = context()) {
  const res = (await handleMessage({ jsonrpc: '2.0', id: 1, method: 'tools/call', params: { name, arguments: args } }, ctx)) as {
    result: { structuredContent?: Record<string, unknown>; isError?: boolean; content: { text: string }[] }
  }
  return res.result
}

const trip = { name: 'Dubai', start_date: '2026-12-08', end_date: '2026-12-15', budget: 40000, currency: 'ETB', local_currency: 'AED' }

describe('MCP protocol', () => {
  it('initializes with a supported protocol version', async () => {
    const res = (await handleMessage(
      { jsonrpc: '2.0', id: 1, method: 'initialize', params: { protocolVersion: '2025-03-26' } },
      context(),
    )) as { result: { protocolVersion: string; capabilities: { tools: unknown } } }
    expect(res.result.protocolVersion).toBe('2025-03-26')
    expect(res.result.capabilities.tools).toBeTruthy()
    const latest = (await handleMessage({ jsonrpc: '2.0', id: 2, method: 'initialize', params: { protocolVersion: '1999-01-01' } }, context())) as {
      result: { protocolVersion: string }
    }
    expect(latest.result.protocolVersion).toBe('2025-06-18')
  })

  it('does not answer notifications, answers batches, rejects unknown methods', async () => {
    expect(await handleMessage({ jsonrpc: '2.0', method: 'notifications/initialized' }, context())).toBeNull()
    const batch = (await handleBody(
      [{ jsonrpc: '2.0', method: 'notifications/initialized' }, { jsonrpc: '2.0', id: 7, method: 'ping' }],
      context(),
    )) as unknown[]
    expect(batch).toEqual([{ jsonrpc: '2.0', id: 7, result: {} }])
    const bad = (await handleMessage({ jsonrpc: '2.0', id: 3, method: 'resources/list' }, context())) as { error: { code: number } }
    expect(bad.error.code).toBe(-32601)
  })

  it('lists every tool with an input schema', async () => {
    const res = (await handleMessage({ jsonrpc: '2.0', id: 1, method: 'tools/list' }, context())) as { result: { tools: typeof TOOLS } }
    expect(res.result.tools.map((t) => t.name)).toEqual(['parse_expenses', 'convert_currency', 'trip_report', 'expenses_csv', 'add_link'])
    for (const t of res.result.tools) expect(t.inputSchema.type).toBe('object')
  })

  it('reports an unknown tool as a protocol error', async () => {
    const res = (await handleMessage({ jsonrpc: '2.0', id: 1, method: 'tools/call', params: { name: 'delete_everything' } }, context())) as {
      error: { code: number }
    }
    expect(res.error.code).toBe(-32602)
  })
})

describe('MCP tools', () => {
  it('parse_expenses reads speech like Quick Add, sharing one currency across the line', async () => {
    const r = await call('parse_expenses', { text: 'mentos twenty dirhams and taxi 35 card' })
    expect(r.structuredContent!.expenses).toEqual([
      expect.objectContaining({ description: 'Mentos', amount: 20, currency: 'AED', category: 'food' }),
      expect.objectContaining({ description: 'Taxi', amount: 35, currency: 'AED', category: 'transport', payment_method: 'card' }),
    ])
  })

  it('convert_currency uses the cross rate and credits the provider', async () => {
    const r = await call('convert_currency', { amount: 100, from: 'aed', to: 'ETB' })
    expect(r.structuredContent!.result).toBeCloseTo(4356.7, 1)
    expect(r.structuredContent!.source).toMatchObject({ provider: 'ExchangeRate-API' })
  })

  it('trip_report converts into the budget currency and includes coach tips', async () => {
    const r = await call('trip_report', {
      trip,
      expenses: [
        { description: 'Hotel', amount: 1000, currency: 'AED', category: 'accommodation', date: '2026-12-08' },
        { description: 'Taxi', amount: 500, currency: 'ETB', category: 'transport', date: '2026-12-11T09:30' },
      ],
    })
    const out = r.structuredContent!
    expect(out.spent).toBeCloseTo(1000 * (160 / 3.6725) + 500, 0)
    expect(out.spent_today).toBe(500)
    expect(out.days).toEqual({ total: 8, elapsed_including_today: 4, left_including_today: 5, after_today: 4 })
    expect(Array.isArray(out.coach)).toBe(true)
  })

  it('parse_expenses keeps a quantity with its item ("hotel 3 nights 900 aed card")', async () => {
    const r = await call('parse_expenses', { text: 'hotel 3 nights 900 aed card' })
    expect(r.structuredContent!.expenses).toEqual([
      expect.objectContaining({ description: 'Hotel 3 nights', amount: 900, currency: 'AED', category: 'accommodation', payment_method: 'card' }),
    ])
    const two = await call('parse_expenses', { text: '2 burger meal 40 aed and sim 10 gb 50' })
    expect(two.structuredContent!.expenses).toEqual([
      expect.objectContaining({ amount: 40, currency: 'AED' }),
      expect.objectContaining({ amount: 50, currency: 'AED' }),
    ])
  })

  it('trip_report gives a negative daily allowance once over budget', async () => {
    const r = await call('trip_report', {
      trip: { ...trip, budget: 1000, local_currency: 'ETB' },
      expenses: [{ amount: 1500, currency: 'ETB', category: 'food', date: '2026-12-10' }],
    })
    expect(r.structuredContent!.over_budget).toBe(true)
    expect(r.structuredContent!.daily_allowance).toBe(-100) // -500 over 5 days left
  })

  it('expenses_csv leaves the time empty when only a date was given', async () => {
    const r = await call('expenses_csv', { trip, expenses: [{ description: 'Water', amount: 5, currency: 'ETB', date: '2026-12-10' }] })
    expect(String(r.structuredContent!.csv)).toContain('2026-12-10,,Water,')
  })

  it('trip_report needs no rates when everything is in the budget currency', async () => {
    const ctx = context()
    await call('trip_report', { trip: { ...trip, local_currency: 'ETB' }, expenses: [{ amount: 100, currency: 'ETB', date: '2026-12-09' }] }, ctx)
    expect(ctx.getRates).not.toHaveBeenCalled()
  })

  it('reports bad input as a readable tool error', async () => {
    const r = await call('trip_report', { trip: { ...trip, currency: 'XYZ' }, expenses: [] })
    expect(r.isError).toBe(true)
    expect(r.content[0]!.text).toMatch(/not supported/)
    const late = await call('trip_report', { trip: { ...trip, end_date: '2026-12-01' }, expenses: [] })
    expect(late.content[0]!.text).toMatch(/before/)
    const date = await call('expenses_csv', { trip, expenses: [{ amount: 1, currency: 'ETB', date: 'yesterday' }] })
    expect(date.content[0]!.text).toMatch(/YYYY-MM-DD/)
  })

  it('expenses_csv uses the app export columns', async () => {
    const r = await call('expenses_csv', { trip, expenses: [{ description: 'Lunch', amount: 60, currency: 'AED', category: 'food', date: '2026-12-10T13:10' }] })
    const csv = String(r.structuredContent!.csv)
    expect(csv.split('\r\n')[0]).toMatch(/^Date,Time,Description,Category/)
    expect(csv).toContain('2026-12-10,13:10,Lunch,')
  })

  it('add_link opens Quick Add pre-filled on the app', async () => {
    const r = await call('add_link', { text: 'mentos 20 aed, taxi 35 card' })
    expect(r.structuredContent!.url).toBe('https://travel-ledger.example/dashboard?add=mentos%2020%20aed%2C%20taxi%2035%20card')
  })
})
