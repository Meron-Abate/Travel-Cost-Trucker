import type { CustomRate, Expense, OnlineRateSnapshot, PlanItem, ReceiptPhoto, Settings, Trip } from '@/types'
import { plain, withDb } from './database'

export const tripRepo = {
  async all(): Promise<Trip[]> {
    return withDb((db) => db.getAll('trips'))
  },
  async put(trip: Trip): Promise<void> {
    await withDb((db) => db.put('trips', plain(trip)))
  },
  /** Deletes the trip with all of its expenses, plans and receipt photos in one transaction. */
  async remove(tripId: string): Promise<void> {
    await withDb(async (db) => {
      const tx = db.transaction(['trips', 'expenses', 'plans', 'receipts'], 'readwrite')
      await tx.objectStore('trips').delete(tripId)
      let cursor = await tx.objectStore('expenses').index('byTrip').openCursor(tripId)
      while (cursor) {
        await cursor.delete()
        cursor = await cursor.continue()
      }
      let planCursor = await tx.objectStore('plans').index('byTrip').openCursor(tripId)
      while (planCursor) {
        await planCursor.delete()
        planCursor = await planCursor.continue()
      }
      let receiptCursor = await tx.objectStore('receipts').index('byTrip').openCursor(tripId)
      while (receiptCursor) {
        await receiptCursor.delete()
        receiptCursor = await receiptCursor.continue()
      }
      await tx.done
    })
  },
}

export const expenseRepo = {
  async all(): Promise<Expense[]> {
    return withDb((db) => db.getAll('expenses'))
  },
  async put(expense: Expense): Promise<void> {
    await withDb((db) => db.put('expenses', plain(expense)))
  },
  async putMany(expenses: Expense[]): Promise<void> {
    await withDb(async (db) => {
      const tx = db.transaction('expenses', 'readwrite')
      await Promise.all([...expenses.map((e) => tx.store.put(plain(e))), tx.done])
    })
  },
  /** Deletes the expense together with its receipt photo. */
  async remove(id: string): Promise<void> {
    await withDb(async (db) => {
      const tx = db.transaction(['expenses', 'receipts'], 'readwrite')
      await Promise.all([tx.objectStore('expenses').delete(id), tx.objectStore('receipts').delete(id), tx.done])
    })
  },
}

/** Receipt photos hold a Blob, so they are stored as-is (not through `plain()`). */
export const receiptRepo = {
  async get(expenseId: string): Promise<ReceiptPhoto | undefined> {
    return withDb((db) => db.get('receipts', expenseId))
  },
  async put(expenseId: string, tripId: string, blob: Blob): Promise<void> {
    await withDb((db) => db.put('receipts', { id: expenseId, tripId, blob, createdAt: new Date().toISOString() }))
  },
  async remove(expenseId: string): Promise<void> {
    await withDb((db) => db.delete('receipts', expenseId))
  },
}

export const customRateRepo = {
  async all(): Promise<CustomRate[]> {
    return withDb((db) => db.getAll('customRates'))
  },
  async put(rate: CustomRate): Promise<void> {
    await withDb((db) => db.put('customRates', plain(rate)))
  },
  async remove(id: string): Promise<void> {
    await withDb((db) => db.delete('customRates', id))
  },
}

/** Online rates live in their own store, so a refresh can never touch custom rates. */
export const snapshotRepo = {
  async latest(): Promise<OnlineRateSnapshot | undefined> {
    return withDb((db) => db.get('rateSnapshots', 'latest'))
  },
  async save(snapshot: OnlineRateSnapshot): Promise<void> {
    await withDb((db) => db.put('rateSnapshots', plain(snapshot)))
  },
}

export const settingsRepo = {
  async get(): Promise<Settings | undefined> {
    return withDb((db) => db.get('settings', 'app'))
  },
  async save(settings: Settings): Promise<void> {
    await withDb((db) => db.put('settings', plain(settings)))
  },
}

export const planRepo = {
  async all(): Promise<PlanItem[]> {
    return withDb((db) => db.getAll('plans'))
  },
  async put(plan: PlanItem): Promise<void> {
    await withDb((db) => db.put('plans', plain(plan)))
  },
  async putMany(plans: PlanItem[]): Promise<void> {
    await withDb(async (db) => {
      const tx = db.transaction('plans', 'readwrite')
      await Promise.all([...plans.map((p) => tx.store.put(plain(p))), tx.done])
    })
  },
  async remove(id: string): Promise<void> {
    await withDb((db) => db.delete('plans', id))
  },
}

export async function clearAllData(): Promise<void> {
  const stores = ['trips', 'expenses', 'customRates', 'rateSnapshots', 'settings', 'plans', 'receipts'] as const
  await withDb(async (db) => {
    const tx = db.transaction([...stores], 'readwrite')
    await Promise.all([...stores.map((s) => tx.objectStore(s).clear()), tx.done])
  })
}
