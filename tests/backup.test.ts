import 'fake-indexeddb/auto'
import { beforeEach, describe, expect, it } from 'vitest'
import { clearAllData, expenseRepo, planRepo, settingsRepo, tripRepo } from '@/db/repositories'
import { base64ToBlob, blobToBase64, BACKUP_VERSION, createBackup, parseBackup, restoreBackup, type BackupFile } from '@/services/backup'
import type { Expense, PlanItem, Settings, Trip } from '@/types'
import { defaultSettings } from '@/stores/settings'

const trip: Trip = {
  id: 't1',
  name: 'Dubai',
  destination: 'Dubai, UAE',
  startDate: '2026-12-20',
  endDate: '2026-12-23',
  budget: 30000,
  currency: 'ETB',
  localCurrency: 'AED',
  status: 'auto',
  isSample: false,
  createdAt: '2026-12-01T00:00:00.000Z',
  updatedAt: '2026-12-01T00:00:00.000Z',
}
const expense: Expense = {
  id: 'e1',
  tripId: 't1',
  description: 'Taxi',
  amount: 35,
  currency: 'AED',
  category: 'transport',
  dateTime: '2026-12-20T10:00',
  paymentMethod: 'card',
  rate: 44.3,
  rateSource: 'online',
  rateAsOf: null,
  convertedAmount: 1550.5,
  convertedCurrency: 'ETB',
  notes: '',
  isSample: false,
  createdAt: '2026-12-20T10:00:00.000Z',
  updatedAt: '2026-12-20T10:00:00.000Z',
}
const plan: PlanItem = {
  id: 'p1',
  tripId: 't1',
  title: 'Perfume',
  kind: 'buy',
  priority: 'must',
  done: false,
  doneAt: null,
  estimate: 300,
  estimateCurrency: 'AED',
  plannedDate: null,
  notes: '',
  isSample: false,
  createdAt: '2026-12-01T00:00:00.000Z',
  updatedAt: '2026-12-01T00:00:00.000Z',
}

beforeEach(async () => {
  await clearAllData()
})

async function seed() {
  await tripRepo.put(trip)
  await expenseRepo.put(expense)
  await planRepo.put(plan)
  await settingsRepo.save({ ...defaultSettings(), displayName: 'Meron', currentTripId: 't1' } as Settings)
}

describe('backup and restore', () => {
  it('round-trips everything through a file', async () => {
    await seed()
    const text = JSON.stringify(await createBackup({ receipts: true }))
    await clearAllData()
    const { file, summary } = parseBackup(text)
    expect(summary).toMatchObject({ trips: 1, expenses: 1, plans: 1, receipts: 0, skipped: 0 })
    await restoreBackup(file)
    expect(await tripRepo.all()).toEqual([trip])
    expect(await expenseRepo.all()).toEqual([expense])
    expect(await planRepo.all()).toEqual([plan])
    // An empty device also gets the preferences back.
    expect((await settingsRepo.get())?.displayName).toBe('Meron')
  })

  it('merges into a device in use: replaces same ids, keeps everything else and its preferences', async () => {
    await seed()
    const text = JSON.stringify(await createBackup({ receipts: false }))
    await clearAllData()
    const other: Trip = { ...trip, id: 't2', name: 'Paris' }
    await tripRepo.put(other)
    await expenseRepo.put({ ...expense, id: 'e1', description: 'Changed since' })
    await settingsRepo.save({ ...defaultSettings(), displayName: 'Phone owner', currentTripId: 't2' } as Settings)
    await restoreBackup(parseBackup(text).file)
    expect((await tripRepo.all()).map((t) => t.id).sort()).toEqual(['t1', 't2'])
    expect((await expenseRepo.all())[0]!.description).toBe('Taxi')
    expect((await settingsRepo.get())?.displayName).toBe('Phone owner')
  })

  it('leaves out damaged records and ones whose trip is not in the file', () => {
    const file = {
      app: 'travel-ledger',
      version: 1,
      exportedAt: '2026-12-12T00:00:00.000Z',
      data: {
        trips: [trip, { ...trip, id: 'bad', endDate: '2026-12-01' }],
        expenses: [expense, { ...expense, id: 'e2', amount: 'lots' }, { ...expense, id: 'e3', tripId: 'nowhere' }],
        plans: [plan],
        customRates: [],
        receipts: [],
      },
    }
    const { summary, file: out } = parseBackup(JSON.stringify(file))
    expect(summary).toMatchObject({ trips: 1, expenses: 1, plans: 1, skipped: 3 })
    expect(out.data.expenses.map((e) => e.id)).toEqual(['e1'])
  })

  it('refuses files that are not backups, are empty, or come from a newer app', () => {
    expect(() => parseBackup('not json')).toThrow(/not a Travel Ledger backup/)
    expect(() => parseBackup(JSON.stringify({ app: 'other', data: {} }))).toThrow(/not a Travel Ledger backup/)
    expect(() => parseBackup(JSON.stringify({ app: 'travel-ledger', version: BACKUP_VERSION + 1, data: { trips: [trip] } }))).toThrow(/newer version/)
    expect(() => parseBackup(JSON.stringify({ app: 'travel-ledger', version: 1, data: { trips: [] } }))).toThrow(/no trips/)
  })

  it('restoring the same backup twice changes nothing', async () => {
    await seed()
    const { file } = parseBackup(JSON.stringify(await createBackup({ receipts: false })))
    await restoreBackup(file)
    await restoreBackup(file)
    expect(await expenseRepo.all()).toHaveLength(1)
    expect(await tripRepo.all()).toHaveLength(1)
  })

  it('keeps receipt photos byte for byte', async () => {
    const bytes = new Uint8Array(70_000).map((_, i) => (i * 31) % 256)
    const text = await blobToBase64(new Blob([bytes], { type: 'image/jpeg' }))
    const back = new Uint8Array(await base64ToBlob(text, 'image/jpeg').arrayBuffer())
    expect(back).toEqual(bytes)
    const withPhoto: BackupFile = JSON.parse(JSON.stringify(await (async () => (await seed(), createBackup({ receipts: false })))()))
    withPhoto.data.receipts = [{ id: 'e1', tripId: 't1', createdAt: '', type: 'image/jpeg', data: text }]
    expect(parseBackup(JSON.stringify(withPhoto)).summary.receipts).toBe(1)
  })
})
