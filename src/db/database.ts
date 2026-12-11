import { openDB, type DBSchema, type IDBPDatabase } from 'idb'
import type { CustomRate, Expense, OnlineRateSnapshot, PlanItem, ReceiptPhoto, Settings, Trip } from '@/types'

interface LedgerDB extends DBSchema {
  trips: { key: string; value: Trip }
  expenses: { key: string; value: Expense; indexes: { byTrip: string } }
  customRates: { key: string; value: CustomRate }
  rateSnapshots: { key: string; value: OnlineRateSnapshot }
  settings: { key: string; value: Settings }
  plans: { key: string; value: PlanItem; indexes: { byTrip: string } }
  receipts: { key: string; value: ReceiptPhoto; indexes: { byTrip: string } }
}

export type LedgerDatabase = IDBPDatabase<LedgerDB>

const DB_NAME = 'travel-ledger'
const DB_VERSION = 3

let dbPromise: Promise<LedgerDatabase> | null = null

export function getDb(): Promise<LedgerDatabase> {
  if (!dbPromise) {
    dbPromise = openDB<LedgerDB>(DB_NAME, DB_VERSION, {
      // Incremental migrations: existing users keep their data when the schema grows.
      upgrade(db, oldVersion) {
        if (oldVersion < 1) {
          db.createObjectStore('trips', { keyPath: 'id' })
          const expenses = db.createObjectStore('expenses', { keyPath: 'id' })
          expenses.createIndex('byTrip', 'tripId')
          db.createObjectStore('customRates', { keyPath: 'id' })
          db.createObjectStore('rateSnapshots', { keyPath: 'id' })
          db.createObjectStore('settings', { keyPath: 'id' })
        }
        if (oldVersion < 2) {
          const plans = db.createObjectStore('plans', { keyPath: 'id' })
          plans.createIndex('byTrip', 'tripId')
        }
        if (oldVersion < 3) {
          const receipts = db.createObjectStore('receipts', { keyPath: 'id' })
          receipts.createIndex('byTrip', 'tripId')
        }
      },
    })
  }
  return dbPromise
}

/** Strip Vue reactivity proxies: IndexedDB's structured clone rejects them. */
export function plain<T>(value: T): T {
  return JSON.parse(JSON.stringify(value)) as T
}
