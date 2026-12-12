import 'fake-indexeddb/auto'
import { beforeEach, describe, expect, it } from 'vitest'
import { createPinia, setActivePinia } from 'pinia'
import { useTripsStore } from '@/stores/trips'
import type { TripInput } from '@/types'

const input: TripInput = {
  name: 'Dubai',
  destination: 'Dubai, UAE',
  startDate: '2026-12-20',
  endDate: '2026-12-23',
  budget: 1000,
  currency: 'ETB',
  localCurrency: 'AED',
  status: 'auto',
  isSample: false,
}

describe('trip dates', () => {
  beforeEach(() => setActivePinia(createPinia()))

  it('refuses a trip that starts after it ends', async () => {
    const trips = useTripsStore()
    await expect(trips.createTrip({ ...input, startDate: '2026-12-24' })).rejects.toThrow(/start date cannot be after the end date/)
    expect(trips.trips).toHaveLength(0)
  })

  it('accepts a one-day trip and refuses to move its start past the end', async () => {
    const trips = useTripsStore()
    const t = await trips.createTrip({ ...input, startDate: '2026-12-23' })
    await expect(trips.updateTrip(t.id, { ...input, startDate: '2026-12-25' })).rejects.toThrow(/start date/)
    expect(trips.trips[0]!.startDate).toBe('2026-12-23')
  })
})
