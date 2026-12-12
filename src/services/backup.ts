/**
 * Backup and restore: everything on this device in one JSON file the traveller keeps
 * (Files, iCloud Drive, email to themselves…). Nothing is uploaded anywhere.
 *
 * Restoring merges: records from the file replace records with the same id, and nothing
 * already on the device is deleted. A file from a newer version of the app is refused.
 */
import type { CustomRate, Expense, OnlineRateSnapshot, PlanItem, Settings, Trip } from '@/types'
import { isCurrencyCode } from '@/constants/currencies'
import { isValidDateKey } from './dates'
import { withDb } from '@/db/database'

export const BACKUP_APP = 'travel-ledger'
export const BACKUP_VERSION = 1
const LAST_BACKUP_KEY = 'travel-ledger:last-backup'

export interface BackupReceipt {
  id: string
  tripId: string
  createdAt: string
  type: string
  /** The photo, base64. */
  data: string
}

export interface BackupFile {
  app: typeof BACKUP_APP
  /** For anyone who opens the file. */
  about?: string
  version: number
  exportedAt: string
  data: {
    trips: Trip[]
    expenses: Expense[]
    plans: PlanItem[]
    customRates: CustomRate[]
    rateSnapshot: OnlineRateSnapshot | null
    settings: Settings | null
    receipts: BackupReceipt[]
  }
}

export interface BackupSummary {
  exportedAt: string
  trips: number
  expenses: number
  plans: number
  receipts: number
  /** Records that were damaged or did not belong to a trip in the file, and are left out. */
  skipped: number
}

// ---------- photos <-> text ----------

export async function blobToBase64(blob: Blob): Promise<string> {
  const bytes = new Uint8Array(await blob.arrayBuffer())
  let binary = ''
  const CHUNK = 0x8000
  for (let i = 0; i < bytes.length; i += CHUNK) binary += String.fromCharCode(...bytes.subarray(i, i + CHUNK))
  return btoa(binary)
}

export function base64ToBlob(data: string, type: string): Blob {
  const binary = atob(data)
  const bytes = new Uint8Array(binary.length)
  for (let i = 0; i < binary.length; i++) bytes[i] = binary.charCodeAt(i)
  return new Blob([bytes], { type })
}

// ---------- create ----------

export async function createBackup(opts: { receipts: boolean }): Promise<BackupFile> {
  const data = await withDb(async (db) => {
    const tx = db.transaction(['trips', 'expenses', 'plans', 'customRates', 'rateSnapshots', 'settings', 'receipts'])
    const [trips, expenses, plans, customRates, snapshot, settings, receipts] = await Promise.all([
      tx.objectStore('trips').getAll(),
      tx.objectStore('expenses').getAll(),
      tx.objectStore('plans').getAll(),
      tx.objectStore('customRates').getAll(),
      tx.objectStore('rateSnapshots').get('latest'),
      tx.objectStore('settings').get('app'),
      opts.receipts ? tx.objectStore('receipts').getAll() : Promise.resolve([]),
    ])
    await tx.done
    return { trips, expenses, plans, customRates, snapshot, settings, receipts }
  })
  const receipts: BackupReceipt[] = []
  for (const r of data.receipts) {
    receipts.push({ id: r.id, tripId: r.tripId, createdAt: r.createdAt, type: r.blob.type || 'image/jpeg', data: await blobToBase64(r.blob) })
  }
  return {
    app: BACKUP_APP,
    about: 'Travel Ledger backup. To bring it back, open Travel Ledger: Settings > Backup > Restore from a file. To read your expenses, use Reports > PDF report or Export CSV instead.',
    version: BACKUP_VERSION,
    exportedAt: new Date().toISOString(),
    data: {
      trips: data.trips,
      expenses: data.expenses,
      plans: data.plans,
      customRates: data.customRates,
      rateSnapshot: data.snapshot ?? null,
      settings: data.settings ?? null,
      receipts,
    },
  }
}

export function backupFileName(date = new Date()): string {
  const pad = (n: number) => String(n).padStart(2, '0')
  return `travel-ledger-backup-${date.getFullYear()}-${pad(date.getMonth() + 1)}-${pad(date.getDate())}.json`
}

// ---------- check ----------

const isObj = (v: unknown): v is Record<string, unknown> => !!v && typeof v === 'object' && !Array.isArray(v)
const isStr = (v: unknown): v is string => typeof v === 'string'
const isNum = (v: unknown): v is number => typeof v === 'number' && Number.isFinite(v)

function validTrip(t: unknown): t is Trip {
  return (
    isObj(t) &&
    isStr(t.id) &&
    isStr(t.name) &&
    isStr(t.startDate) &&
    isStr(t.endDate) &&
    isValidDateKey(t.startDate) &&
    isValidDateKey(t.endDate) &&
    t.endDate >= t.startDate &&
    isNum(t.budget) &&
    isCurrencyCode(t.currency)
  )
}
function validExpense(e: unknown): e is Expense {
  return (
    isObj(e) &&
    isStr(e.id) &&
    isStr(e.tripId) &&
    isNum(e.amount) &&
    isCurrencyCode(e.currency) &&
    isStr(e.dateTime) &&
    isNum(e.rate) &&
    isNum(e.convertedAmount) &&
    isCurrencyCode(e.convertedCurrency)
  )
}
function validPlan(p: unknown): p is PlanItem {
  return isObj(p) && isStr(p.id) && isStr(p.tripId) && isStr(p.title)
}
function validRate(r: unknown): r is CustomRate {
  return isObj(r) && isStr(r.id) && isCurrencyCode(r.from) && isCurrencyCode(r.to) && isNum(r.rate) && r.rate > 0
}
function validReceipt(r: unknown): r is BackupReceipt {
  return isObj(r) && isStr(r.id) && isStr(r.tripId) && isStr(r.data) && isStr(r.type) && /^image\//.test(r.type)
}
function validSnapshot(s: unknown): s is OnlineRateSnapshot {
  return isObj(s) && s.id === 'latest' && isStr(s.base) && isObj(s.rates) && isStr(s.fetchedAt)
}

/**
 * Read a backup file. Throws with a message for the traveller when it is not a Travel Ledger
 * backup; damaged records inside an otherwise good file are left out and counted.
 */
export function parseBackup(text: string): { file: BackupFile; summary: BackupSummary } {
  let raw: unknown
  try {
    raw = JSON.parse(text)
  } catch {
    throw new Error('This file is not a Travel Ledger backup.')
  }
  if (!isObj(raw) || raw.app !== BACKUP_APP || !isObj(raw.data)) throw new Error('This file is not a Travel Ledger backup.')
  if (!isNum(raw.version) || raw.version > BACKUP_VERSION) {
    throw new Error('This backup was made by a newer version of Travel Ledger. Update the app and try again.')
  }
  const d = raw.data
  const list = (v: unknown) => (Array.isArray(v) ? v : [])
  let skipped = 0
  const keep = <T>(items: unknown[], ok: (x: unknown) => x is T): T[] => {
    const out = items.filter(ok)
    skipped += items.length - out.length
    return out
  }
  const trips = keep(list(d.trips), validTrip).map((t) => ({ ...t, localCurrency: isCurrencyCode(t.localCurrency) ? t.localCurrency : t.currency }))
  const tripIds = new Set(trips.map((t) => t.id))
  const belongs = <T extends { tripId: string }>(items: T[]): T[] => {
    const out = items.filter((x) => tripIds.has(x.tripId))
    skipped += items.length - out.length
    return out
  }
  const expenses = belongs(keep(list(d.expenses), validExpense))
  const plans = belongs(keep(list(d.plans), validPlan))
  const receipts = belongs(keep(list(d.receipts), validReceipt))
  const customRates = keep(list(d.customRates), validRate)
  const file: BackupFile = {
    app: BACKUP_APP,
    version: raw.version,
    exportedAt: isStr(raw.exportedAt) ? raw.exportedAt : '',
    data: {
      trips,
      expenses,
      plans,
      customRates,
      rateSnapshot: validSnapshot(d.rateSnapshot) ? d.rateSnapshot : null,
      settings: isObj(d.settings) && d.settings.id === 'app' ? (d.settings as unknown as Settings) : null,
      receipts,
    },
  }
  if (!trips.length) throw new Error('This backup has no trips in it.')
  return {
    file,
    summary: { exportedAt: file.exportedAt, trips: trips.length, expenses: expenses.length, plans: plans.length, receipts: receipts.length, skipped },
  }
}

// ---------- restore ----------

/**
 * Write a checked backup into this device, all or nothing (one transaction). Preferences are
 * taken from the file only on a device that has no trips yet, so restoring onto a phone in use
 * does not change its look or selected trip. The newer of the two saved online rates is kept.
 */
export async function restoreBackup(file: BackupFile): Promise<void> {
  const receipts = file.data.receipts.map((r) => ({ id: r.id, tripId: r.tripId, createdAt: r.createdAt || file.exportedAt, blob: base64ToBlob(r.data, r.type) }))
  await withDb(async (db) => {
    const tx = db.transaction(['trips', 'expenses', 'plans', 'customRates', 'rateSnapshots', 'settings', 'receipts'], 'readwrite')
    const hadTrips = (await tx.objectStore('trips').count()) > 0
    const puts: Promise<unknown>[] = []
    for (const t of file.data.trips) puts.push(tx.objectStore('trips').put(t))
    for (const e of file.data.expenses) puts.push(tx.objectStore('expenses').put(e))
    for (const p of file.data.plans) puts.push(tx.objectStore('plans').put(p))
    for (const r of file.data.customRates) puts.push(tx.objectStore('customRates').put(r))
    for (const r of receipts) puts.push(tx.objectStore('receipts').put(r))
    const incoming = file.data.rateSnapshot
    if (incoming) {
      const current = await tx.objectStore('rateSnapshots').get('latest')
      if (!current || current.fetchedAt < incoming.fetchedAt) puts.push(tx.objectStore('rateSnapshots').put(incoming))
    }
    if (!hadTrips && file.data.settings) puts.push(tx.objectStore('settings').put(file.data.settings))
    await Promise.all([...puts, tx.done])
  })
}

// ---------- reminder ----------

export function lastBackupAt(): string | null {
  try {
    return localStorage.getItem(LAST_BACKUP_KEY)
  } catch {
    return null
  }
}
export function markBackedUp(at = new Date().toISOString()): void {
  try {
    localStorage.setItem(LAST_BACKUP_KEY, at)
  } catch {
    /* private mode: no reminder, the backup itself still worked */
  }
}
