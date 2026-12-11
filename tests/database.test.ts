import 'fake-indexeddb/auto'
import { describe, expect, it } from 'vitest'
import { getDb } from '@/db/database'
import { expenseRepo, tripRepo } from '@/db/repositories'
import type { Trip } from '@/types'

const trip: Trip = {
  id: 't1',
  name: 'Test',
  destination: 'Dubai',
  startDate: '2026-12-11',
  endDate: '2026-12-17',
  budget: 1000,
  currency: 'ETB',
  localCurrency: 'AED',
  status: 'auto',
  isSample: false,
  createdAt: '2026-12-11T00:00:00.000Z',
  updatedAt: '2026-12-11T00:00:00.000Z',
}

describe('database connection', () => {
  it('reconnects when the browser closed the connection (iOS Safari after switching apps)', async () => {
    const db = await getDb()
    db.close()
    // Using the closed connection directly fails exactly like on the iPhone…
    let error: unknown
    try {
      db.transaction('trips')
    } catch (e) {
      error = e
    }
    expect((error as DOMException).name).toBe('InvalidStateError')
    // …but the app's repositories reopen it and the save succeeds.
    await tripRepo.put(trip)
    expect(await tripRepo.all()).toEqual([trip])
  })

  it('keeps working for multi-store transactions after another close', async () => {
    ;(await getDb()).close()
    await tripRepo.remove('t1')
    expect(await tripRepo.all()).toEqual([])
    expect(await expenseRepo.all()).toEqual([])
  })
})
