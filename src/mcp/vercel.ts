/**
 * Vercel Function wrapper for the MCP server. Bundled into api/mcp.js by
 * `npm run build:mcp` (the bundle is committed, so the deploy needs no extra step).
 */
import type { OnlineRateSnapshot } from '@/types'
import { fetchOnlineRates } from '@/services/rateProvider'
import { handleBody } from './server'

const CORS = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Methods': 'POST, OPTIONS',
  'Access-Control-Allow-Headers': 'Content-Type, Accept, Mcp-Session-Id, Mcp-Protocol-Version, Authorization',
  'Access-Control-Expose-Headers': 'Mcp-Session-Id',
}
const MAX_BODY = 1_000_000

/** Rates change daily; keep them for an hour per warm instance. */
let cached: { at: number; snap: OnlineRateSnapshot } | null = null
async function getRates(): Promise<OnlineRateSnapshot> {
  if (cached && Date.now() - cached.at < 3_600_000) return cached.snap
  const snap = await fetchOnlineRates(8000)
  cached = { at: Date.now(), snap }
  return snap
}

function json(body: unknown, status = 200): Response {
  return new Response(JSON.stringify(body), { status, headers: { ...CORS, 'Content-Type': 'application/json' } })
}

export async function POST(request: Request): Promise<Response> {
  const text = await request.text()
  if (text.length > MAX_BODY) return json({ jsonrpc: '2.0', id: null, error: { code: -32600, message: 'Request too large' } }, 413)
  let body: unknown
  try {
    body = JSON.parse(text)
  } catch {
    return json({ jsonrpc: '2.0', id: null, error: { code: -32700, message: 'Parse error' } }, 400)
  }
  const out = await handleBody(body, {
    getRates,
    today: () => new Date().toISOString().slice(0, 10),
    appUrl: new URL(request.url).origin,
  })
  return out === null ? new Response(null, { status: 202, headers: CORS }) : json(out)
}

/** Stateless server: no event stream to open and no session to end. */
export function GET(): Response {
  return new Response('Travel Ledger MCP server. Send JSON-RPC with POST.', {
    status: 405,
    headers: { ...CORS, Allow: 'POST, OPTIONS', 'Content-Type': 'text/plain' },
  })
}
export const DELETE = GET

export function OPTIONS(): Response {
  return new Response(null, { status: 204, headers: CORS })
}
