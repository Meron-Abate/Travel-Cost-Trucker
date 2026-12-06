import type { OnlineRateSnapshot } from '@/types'

/**
 * ExchangeRate-API open access endpoint: free, keyless, CORS-enabled, updated daily.
 * Attribution is required by its terms and is shown wherever online rates appear.
 */
export const RATE_PROVIDER = {
  name: 'ExchangeRate-API',
  attributionUrl: 'https://www.exchangerate-api.com',
  endpoint: 'https://open.er-api.com/v6/latest/USD',
}

interface ProviderResponse {
  result?: string
  base_code?: string
  time_last_update_unix?: number
  rates?: Record<string, unknown>
}

export async function fetchOnlineRates(timeoutMs = 10_000): Promise<OnlineRateSnapshot> {
  const controller = new AbortController()
  const timer = setTimeout(() => controller.abort(), timeoutMs)
  try {
    const res = await fetch(RATE_PROVIDER.endpoint, { signal: controller.signal, cache: 'no-store' })
    if (!res.ok) throw new Error(`Rate service responded with ${res.status}.`)
    const data = (await res.json()) as ProviderResponse
    if (data.result !== 'success' || !data.rates || typeof data.rates !== 'object') {
      throw new Error('Rate service returned an unexpected response.')
    }
    const rates: Record<string, number> = {}
    for (const [code, value] of Object.entries(data.rates)) {
      if (typeof value === 'number' && Number.isFinite(value) && value > 0) rates[code] = value
    }
    const published = data.time_last_update_unix ? new Date(data.time_last_update_unix * 1000) : new Date()
    return {
      id: 'latest',
      base: data.base_code ?? 'USD',
      rates,
      provider: RATE_PROVIDER.name,
      providerUpdatedAt: published.toISOString(),
      fetchedAt: new Date().toISOString(),
    }
  } catch (err) {
    if (err instanceof DOMException && err.name === 'AbortError') throw new Error('Rate service timed out.')
    if (err instanceof TypeError) throw new Error('Could not reach the rate service.')
    throw err
  } finally {
    clearTimeout(timer)
  }
}
