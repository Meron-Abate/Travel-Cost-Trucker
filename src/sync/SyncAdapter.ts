import type { CustomRate, Expense, Trip } from '@/types'

/**
 * Contract for an optional cloud sync layer (planned: Supabase/PostgreSQL, see
 * supabase/schema.sql). The app is local-first: IndexedDB is always the source the
 * UI reads from, and a sync adapter reconciles it with the cloud in the background.
 *
 * Records already carry what sync needs: UUID ids (safe to create offline) and
 * `updatedAt` timestamps (last-write-wins reconciliation).
 *
 * No adapter is wired into the UI yet.
 */
export interface SyncChanges {
  trips: Trip[]
  expenses: Expense[]
  customRates: CustomRate[]
  deletedIds: string[]
}

export interface SyncAdapter {
  readonly name: string
  isAvailable(): Promise<boolean>
  /** Upload local changes made since `since` (ISO). */
  push(changes: SyncChanges): Promise<void>
  /** Download remote changes made since `since` (ISO). */
  pull(since: string | null): Promise<SyncChanges>
}
