/**
 * Travel Ledger MCP server (Model Context Protocol, stateless Streamable HTTP).
 *
 * There is no database and no account: a traveller's data lives only in their browser.
 * An agent passes the trip and expenses in each call and gets the app's own answers back
 * (the same parsing, budget maths and coach as the app). To put something *into* the app,
 * `add_link` returns a link that opens Quick Add pre-filled on the traveller's device.
 */
import type { CurrencyCode, Expense, ExpenseCategory, OnlineRateSnapshot, PlanItem, Trip } from '@/types'
import { CURRENCY_CODES, isCurrencyCode } from '@/constants/currencies'
import { CATEGORIES } from '@/constants/categories'
import { parseQuickEntries } from '@/services/quickEntry'
import { normalizeSpoken } from '@/services/spokenEntry'
import { onlineCrossRate } from '@/services/conversion'
import { budgetSummary, categoryBreakdown } from '@/services/reports'
import { coachTips } from '@/services/coach'
import { expensesToCsv } from '@/services/csv'
import { roundTo } from '@/services/money'
import { RATE_PROVIDER } from '@/services/rateProvider'

export const SERVER_INFO = { name: 'travel-ledger', title: 'Travel Ledger', version: '1.0.0' }
export const PROTOCOL_VERSIONS = ['2025-06-18', '2025-03-26', '2024-11-05']

export interface McpContext {
  /** Latest online rates (quoted against one base). */
  getRates: () => Promise<OnlineRateSnapshot>
  /** Today's date, YYYY-MM-DD, in the traveller's time zone when known. */
  today: () => string
  /** Where the app is served, e.g. https://travel-ledger-beige.vercel.app */
  appUrl: string
}

type Json = Record<string, unknown>
interface RpcRequest {
  jsonrpc?: string
  id?: string | number | null
  method?: unknown
  params?: unknown
}

/** Bad input from the agent: reported as a tool error it can read and fix. */
class InputError extends Error {}

const CODES = CURRENCY_CODES.join(', ')
const CATEGORY_IDS = CATEGORIES.map((c) => c.id) as ExpenseCategory[]

const tripSchema = {
  type: 'object',
  description: 'The trip, as the traveller set it up in Travel Ledger.',
  properties: {
    name: { type: 'string' },
    destination: { type: 'string' },
    start_date: { type: 'string', description: 'YYYY-MM-DD' },
    end_date: { type: 'string', description: 'YYYY-MM-DD' },
    budget: { type: 'number', description: 'Total budget, in `currency`.' },
    currency: { type: 'string', description: `Budget (home) currency: ${CODES}.` },
    local_currency: { type: 'string', description: `Currency spent at the destination: ${CODES}.` },
  },
  required: ['start_date', 'end_date', 'budget', 'currency'],
}

const expensesSchema = {
  type: 'array',
  description: 'Expenses of the trip. Amounts in other currencies are converted at live rates.',
  items: {
    type: 'object',
    properties: {
      description: { type: 'string' },
      amount: { type: 'number' },
      currency: { type: 'string', description: CODES },
      category: { type: 'string', enum: CATEGORY_IDS },
      date: { type: 'string', description: 'YYYY-MM-DD or YYYY-MM-DDTHH:mm' },
      payment_method: { type: 'string', enum: ['cash', 'card', 'bank_transfer', 'other'] },
    },
    required: ['amount', 'currency', 'date'],
  },
}

export const TOOLS = [
  {
    name: 'parse_expenses',
    title: 'Read expenses from text',
    description:
      'Turn a typed or spoken line like "mentos 20 dirhams and taxi 35 card" into expenses (description, amount, currency, category, payment). Works the same as Quick Add in the app.',
    inputSchema: {
      type: 'object',
      properties: {
        text: { type: 'string', description: 'What the traveller said or typed.' },
        default_currency: { type: 'string', description: `Used when no currency is said: ${CODES}.` },
      },
      required: ['text'],
    },
    annotations: { readOnlyHint: true, openWorldHint: false },
  },
  {
    name: 'convert_currency',
    title: 'Convert currency',
    description: 'Convert an amount between currencies at the latest online rate (ExchangeRate-API, updated daily).',
    inputSchema: {
      type: 'object',
      properties: {
        amount: { type: 'number' },
        from: { type: 'string', description: 'ISO code, e.g. AED' },
        to: { type: 'string', description: 'ISO code, e.g. ETB' },
      },
      required: ['amount', 'from', 'to'],
    },
    annotations: { readOnlyHint: true, openWorldHint: true },
  },
  {
    name: 'trip_report',
    title: 'Budget status and coach tips',
    description:
      'Budget status for a trip (spent, remaining, daily allowance, top categories) and the budget coach tips the app would show.',
    inputSchema: {
      type: 'object',
      properties: {
        trip: tripSchema,
        expenses: expensesSchema,
        plans: {
          type: 'array',
          description: 'Optional open plans, so the coach can count them.',
          items: {
            type: 'object',
            properties: {
              title: { type: 'string' },
              estimate: { type: 'number' },
              currency: { type: 'string' },
              done: { type: 'boolean' },
              date: { type: 'string', description: 'YYYY-MM-DD' },
            },
            required: ['title'],
          },
        },
        today: { type: 'string', description: "YYYY-MM-DD. Defaults to today's date." },
      },
      required: ['trip', 'expenses'],
    },
    annotations: { readOnlyHint: true, openWorldHint: true },
  },
  {
    name: 'expenses_csv',
    title: 'Expenses as CSV',
    description: 'The expenses as a CSV in the same columns as the app export, converted into the budget currency.',
    inputSchema: {
      type: 'object',
      properties: { trip: tripSchema, expenses: expensesSchema },
      required: ['trip', 'expenses'],
    },
    annotations: { readOnlyHint: true, openWorldHint: true },
  },
  {
    name: 'add_link',
    title: 'Link to add in the app',
    description:
      "A link that opens Travel Ledger with Quick Add filled in. The traveller checks it and taps Add; the data is saved only on their device. Give this link to the traveller instead of claiming the expense was saved.",
    inputSchema: {
      type: 'object',
      properties: { text: { type: 'string', description: 'e.g. "mentos 20 aed, taxi 35 card"' } },
      required: ['text'],
    },
    annotations: { readOnlyHint: true, openWorldHint: false },
  },
]

const INSTRUCTIONS =
  'Travel Ledger keeps travel expenses on the traveller\'s own device; this server stores nothing. ' +
  'Pass the trip and expenses in each call. To record an expense, call add_link and give the traveller the link: ' +
  'it opens Quick Add pre-filled and they tap Add.'

// ---------- input helpers ----------

function obj(v: unknown, what: string): Json {
  if (!v || typeof v !== 'object' || Array.isArray(v)) throw new InputError(`${what} must be an object.`)
  return v as Json
}
function str(v: unknown, what: string, required = true): string {
  if (v === undefined || v === null || v === '') {
    if (required) throw new InputError(`${what} is required.`)
    return ''
  }
  if (typeof v !== 'string') throw new InputError(`${what} must be text.`)
  return v.trim()
}
function num(v: unknown, what: string): number {
  if (typeof v !== 'number' || !Number.isFinite(v)) throw new InputError(`${what} must be a number.`)
  return v
}
function currency(v: unknown, what: string): CurrencyCode {
  const code = str(v, what).toUpperCase()
  if (!isCurrencyCode(code)) throw new InputError(`${what} "${code}" is not supported. Use one of ${CODES}.`)
  return code
}
function dateKey(v: unknown, what: string): string {
  const s = str(v, what)
  if (!/^\d{4}-\d{2}-\d{2}$/.test(s) || Number.isNaN(Date.parse(s))) throw new InputError(`${what} must be YYYY-MM-DD.`)
  return s
}
function dateTime(v: unknown, what: string): string {
  const s = str(v, what)
  // No time given: keep the date alone, so exports leave the time empty instead of inventing one.
  if (/^\d{4}-\d{2}-\d{2}$/.test(s)) return s
  const m = /^(\d{4}-\d{2}-\d{2})[T ](\d{2}:\d{2})/.exec(s)
  if (!m) throw new InputError(`${what} must be YYYY-MM-DD or YYYY-MM-DDTHH:mm.`)
  return `${m[1]}T${m[2]}`
}

function readTrip(v: unknown): Trip {
  const t = obj(v, 'trip')
  const start = dateKey(t.start_date, 'trip.start_date')
  const end = dateKey(t.end_date, 'trip.end_date')
  if (end < start) throw new InputError('trip.end_date is before trip.start_date.')
  const budget = num(t.budget, 'trip.budget')
  if (budget < 0) throw new InputError('trip.budget cannot be negative.')
  const home = currency(t.currency, 'trip.currency')
  const now = new Date().toISOString()
  return {
    id: 'trip',
    name: str(t.name, 'trip.name', false) || 'Trip',
    destination: str(t.destination, 'trip.destination', false),
    startDate: start,
    endDate: end,
    budget,
    currency: home,
    localCurrency: t.local_currency ? currency(t.local_currency, 'trip.local_currency') : home,
    status: 'auto',
    isSample: false,
    createdAt: now,
    updatedAt: now,
  } as Trip
}

const PAYMENTS = ['cash', 'card', 'bank_transfer', 'other'] as const

/** Expenses converted into the budget currency at the latest rate. */
async function readExpenses(v: unknown, trip: Trip, ctx: McpContext): Promise<{ list: Expense[]; rates: OnlineRateSnapshot | null }> {
  if (!Array.isArray(v)) throw new InputError('expenses must be a list.')
  if (v.length > 5000) throw new InputError('Too many expenses (at most 5000 per call).')
  const raw = v.map((item, i) => {
    const e = obj(item, `expenses[${i}]`)
    const amount = num(e.amount, `expenses[${i}].amount`)
    const cat = e.category === undefined ? 'other' : str(e.category, `expenses[${i}].category`)
    if (!CATEGORY_IDS.includes(cat as ExpenseCategory)) throw new InputError(`expenses[${i}].category must be one of ${CATEGORY_IDS.join(', ')}.`)
    const pay = e.payment_method === undefined ? 'cash' : str(e.payment_method, `expenses[${i}].payment_method`)
    if (!(PAYMENTS as readonly string[]).includes(pay)) throw new InputError(`expenses[${i}].payment_method must be one of ${PAYMENTS.join(', ')}.`)
    return {
      description: str(e.description, `expenses[${i}].description`, false),
      amount,
      currency: currency(e.currency, `expenses[${i}].currency`),
      category: cat as ExpenseCategory,
      paymentMethod: pay as Expense['paymentMethod'],
      dateTime: dateTime(e.date, `expenses[${i}].date`),
    }
  })
  const needRates = raw.some((e) => e.currency !== trip.currency)
  const rates = needRates ? await ctx.getRates() : null
  const list = raw.map((e, i): Expense => {
    const rate = onlineCrossRate(rates, e.currency, trip.currency)
    if (rate === null) throw new InputError(`No rate for ${e.currency} → ${trip.currency} (expenses[${i}]).`)
    return {
      id: `e${i}`,
      tripId: trip.id,
      ...e,
      rate,
      rateSource: e.currency === trip.currency ? 'same' : 'online',
      rateAsOf: e.currency === trip.currency ? null : (rates?.providerUpdatedAt ?? null),
      convertedAmount: roundTo(e.amount * rate, 2),
      convertedCurrency: trip.currency,
      notes: '',
      isSample: false,
      createdAt: '',
      updatedAt: '',
    } as Expense
  })
  return { list, rates }
}

function readPlans(v: unknown, trip: Trip): PlanItem[] {
  if (v === undefined) return []
  if (!Array.isArray(v)) throw new InputError('plans must be a list.')
  return v.map((item, i): PlanItem => {
    const p = obj(item, `plans[${i}]`)
    const estimate = p.estimate === undefined || p.estimate === null ? null : num(p.estimate, `plans[${i}].estimate`)
    return {
      id: `p${i}`,
      tripId: trip.id,
      title: str(p.title, `plans[${i}].title`),
      kind: 'buy',
      priority: 'must',
      done: p.done === true,
      doneAt: null,
      estimate,
      estimateCurrency: estimate === null ? null : p.currency ? currency(p.currency, `plans[${i}].currency`) : trip.localCurrency,
      plannedDate: p.date ? dateKey(p.date, `plans[${i}].date`) : null,
      notes: '',
      isSample: false,
      createdAt: '',
      updatedAt: '',
    } as PlanItem
  })
}

// ---------- tools ----------

function attribution(rates: OnlineRateSnapshot | null): Json | undefined {
  return rates ? { provider: RATE_PROVIDER.name, url: RATE_PROVIDER.attributionUrl, rates_as_of: rates.providerUpdatedAt } : undefined
}

async function callTool(name: string, args: Json, ctx: McpContext): Promise<Json> {
  switch (name) {
    case 'parse_expenses': {
      const text = str(args.text, 'text')
      if (text.length > 2000) throw new InputError('text is too long (at most 2000 characters).')
      const fallback = args.default_currency ? currency(args.default_currency, 'default_currency') : null
      const entries = parseQuickEntries(normalizeSpoken(text))
      // A currency said once applies to the whole line, as in the app.
      const lineCurrency = entries.find((e) => e.currency)?.currency ?? fallback
      return {
        expenses: entries.map((e) => ({
          description: e.description,
          amount: e.amount,
          currency: e.currency ?? lineCurrency,
          category: e.category ?? 'other',
          payment_method: e.paymentMethod ?? 'cash',
          missing_price: e.amount === null,
        })),
      }
    }
    case 'convert_currency': {
      const amount = num(args.amount, 'amount')
      const from = str(args.from, 'from').toUpperCase()
      const to = str(args.to, 'to').toUpperCase()
      if (!/^[A-Z]{3}$/.test(from) || !/^[A-Z]{3}$/.test(to)) throw new InputError('from and to must be 3-letter currency codes.')
      const rates = await ctx.getRates()
      const rate = onlineCrossRate(rates, from, to)
      if (rate === null) throw new InputError(`No online rate for ${from} → ${to}.`)
      return { amount, from, to, rate, result: roundTo(amount * rate, 2), source: attribution(rates) }
    }
    case 'trip_report': {
      const trip = readTrip(args.trip)
      const { list, rates } = await readExpenses(args.expenses, trip, ctx)
      const plans = readPlans(args.plans, trip)
      const today = args.today ? dateKey(args.today, 'today') : ctx.today()
      const allRates = rates ?? (plans.some((p) => p.estimateCurrency && p.estimateCurrency !== trip.currency) || trip.localCurrency !== trip.currency ? await ctx.getRates() : null)
      const toHome = (amount: number, c: CurrencyCode) => {
        const r = onlineCrossRate(allRates, c, trip.currency)
        return r === null ? null : amount * r
      }
      const summary = budgetSummary(trip, list, today)
      const tips = coachTips({
        trip,
        expenses: list,
        plans,
        today,
        toHome,
        homeToLocal: onlineCrossRate(allRates, trip.currency, trip.localCurrency),
      })
      return {
        currency: trip.currency,
        today,
        budget: summary.budget,
        spent: summary.spent,
        remaining: summary.remaining,
        used_percent: roundTo(summary.utilization * 100, 1),
        over_budget: summary.overBudget,
        spent_today: summary.todaySpent,
        // Today counts as both elapsed and left (it is under way), so the two overlap by one day.
        days: {
          total: summary.daysTotal,
          elapsed_including_today: summary.daysElapsed,
          left_including_today: summary.daysLeft,
          after_today: Math.max(0, summary.daysLeft - 1),
        },
        daily_average: summary.dailyAverage,
        // Remaining budget per day left (today included); negative when already over budget.
        daily_allowance: summary.daysLeft > 0 ? roundTo(summary.remaining / summary.daysLeft, 2) : null,
        by_category: categoryBreakdown(list, trip.currency).map((c) => ({ category: c.category, total: c.total, share: roundTo(c.share * 100, 1) })),
        coach: tips.map((t) => ({ tone: t.tone, title: t.title, body: t.body, ...(t.suggestedBudget ? { suggested_budget: t.suggestedBudget } : {}) })),
        source: attribution(allRates),
      }
    }
    case 'expenses_csv': {
      const trip = readTrip(args.trip)
      const { list } = await readExpenses(args.expenses, trip, ctx)
      return { csv: expensesToCsv(list) }
    }
    case 'add_link': {
      const text = str(args.text, 'text')
      if (text.length > 300) throw new InputError('text is too long for a link (at most 300 characters).')
      const url = `${ctx.appUrl.replace(/\/$/, '')}/dashboard?add=${encodeURIComponent(text)}`
      return { url, note: 'Opens Quick Add pre-filled. The traveller taps Add to save it on their device.' }
    }
    default:
      throw new RpcError(-32602, `Unknown tool: ${name}`)
  }
}

// ---------- JSON-RPC ----------

class RpcError extends Error {
  constructor(
    readonly code: number,
    message: string,
  ) {
    super(message)
  }
}

function rpcError(id: RpcRequest['id'], code: number, message: string): Json {
  return { jsonrpc: '2.0', id: id ?? null, error: { code, message } }
}

/** Handle one JSON-RPC message. Returns null for notifications (no response). */
export async function handleMessage(msg: unknown, ctx: McpContext): Promise<Json | null> {
  if (!msg || typeof msg !== 'object' || Array.isArray(msg)) return rpcError(null, -32600, 'Invalid request')
  const req = msg as RpcRequest
  const isNotification = req.id === undefined
  if (typeof req.method !== 'string') return isNotification ? null : rpcError(req.id, -32600, 'Invalid request')
  if (isNotification) return null
  const params = (req.params && typeof req.params === 'object' ? req.params : {}) as Json
  const ok = (result: Json): Json => ({ jsonrpc: '2.0', id: req.id ?? null, result })
  try {
    switch (req.method) {
      case 'initialize': {
        const asked = typeof params.protocolVersion === 'string' ? params.protocolVersion : ''
        return ok({
          protocolVersion: PROTOCOL_VERSIONS.includes(asked) ? asked : PROTOCOL_VERSIONS[0],
          capabilities: { tools: { listChanged: false } },
          serverInfo: SERVER_INFO,
          instructions: INSTRUCTIONS,
        })
      }
      case 'ping':
        return ok({})
      case 'tools/list':
        return ok({ tools: TOOLS })
      case 'tools/call': {
        const name = typeof params.name === 'string' ? params.name : ''
        const args = params.arguments && typeof params.arguments === 'object' ? (params.arguments as Json) : {}
        try {
          const out = await callTool(name, args, ctx)
          return ok({ content: [{ type: 'text', text: JSON.stringify(out, null, 2) }], structuredContent: out })
        } catch (err) {
          if (err instanceof RpcError) throw err
          const message = err instanceof InputError ? err.message : err instanceof Error ? `Failed: ${err.message}` : 'Failed.'
          return ok({ content: [{ type: 'text', text: message }], isError: true })
        }
      }
      default:
        return rpcError(req.id, -32601, `Method not found: ${req.method}`)
    }
  } catch (err) {
    if (err instanceof RpcError) return rpcError(req.id, err.code, err.message)
    return rpcError(req.id, -32603, 'Internal error')
  }
}

/** A POST body: one message or a batch. Returns null when nothing needs a response. */
export async function handleBody(body: unknown, ctx: McpContext): Promise<Json | Json[] | null> {
  if (Array.isArray(body)) {
    const out = (await Promise.all(body.map((m) => handleMessage(m, ctx)))).filter((r): r is Json => r !== null)
    return out.length ? out : null
  }
  return handleMessage(body, ctx)
}
