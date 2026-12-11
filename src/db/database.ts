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

function forget(p: Promise<LedgerDatabase>) {
  if (dbPromise === p) dbPromise = null
}

function open(): Promise<LedgerDatabase> {
  const p: Promise<LedgerDatabase> = openDB<LedgerDB>(DB_NAME, DB_VERSION, {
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
    // Another tab runs a newer version of the app and needs to upgrade: step aside.
    blocking() {
      forget(p)
      void p.then((db) => db.close())
    },
    // The browser closed the connection (iOS Safari does this when the app is in the background).
    terminated() {
      forget(p)
    },
  })
  p.catch(() => forget(p))
  return p
}

export function getDb(): Promise<LedgerDatabase> {
  return (dbPromise ??= open())
}

/** The connection was closed under us: true for iOS Safari's "database connection is closing" and similar. */
export function isConnectionLost(err: unknown): boolean {
  if (!(err instanceof DOMException)) return false
  if (err.name === 'InvalidStateError') return true
  return /clos(ing|ed)|connection|lost/i.test(err.message) && ['UnknownError', 'AbortError'].includes(err.name)
}

/**
 * Run a database operation. If the browser closed the connection (common on iPhones after
 * switching apps), reopen it and retry once. A failed transaction never commits anything,
 * so the retry cannot write twice.
 */
export async function withDb<T>(fn: (db: LedgerDatabase) => Promise<T>): Promise<T> {
  const p = getDb()
  try {
    return await fn(await p)
  } catch (err) {
    if (!isConnectionLost(err)) throw err
    forget(p)
    void p.then((db) => db.close()).catch(() => {})
    return fn(await getDb())
  }
}

/** Strip Vue reactivity proxies: IndexedDB's structured clone rejects them. */
export function plain<T>(value: T): T {
  return JSON.parse(JSON.stringify(value)) as T
}
