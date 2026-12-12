import { ref } from 'vue'
import { useSettingsStore } from '@/stores/settings'
import { useTripsStore } from '@/stores/trips'
import { useExpensesStore } from '@/stores/expenses'
import { usePlansStore } from '@/stores/plans'
import { useRatesStore } from '@/stores/rates'
import { useUiStore } from '@/stores/ui'
import { backupFileName, createBackup, lastBackupAt, markBackedUp, parseBackup, restoreBackup } from '@/services/backup'
import { formatLongDate, toDateKey } from '@/services/dates'

const last = ref<string | null>(lastBackupAt())

/** Back up to a file the traveller keeps, and restore from one. Used in Settings and on the first screen. */
export function useBackup() {
  const ui = useUiStore()
  const busy = ref<'backup' | 'restore' | null>(null)

  async function backUp(includeReceipts: boolean): Promise<void> {
    if (busy.value) return
    busy.value = 'backup'
    try {
      const backup = await createBackup({ receipts: includeReceipts })
      const name = backupFileName()
      // Line breaks and indentation: file viewers (Telegram, Files) show one enormous line as a blank page.
      const file = new File([JSON.stringify(backup, null, 1)], name, { type: 'application/json' })
      // Phones and tablets: the share sheet (Save to Files, iCloud Drive, Telegram, email…).
      // Computers: a normal download (desktop share panels are awkward for saving a file).
      const touch = window.matchMedia?.('(pointer: coarse)').matches
      if (touch && navigator.canShare?.({ files: [file] })) {
        try {
          // The file alone: with a title or text next to it, some apps (Telegram among them) keep the text and drop the file.
          await navigator.share({ files: [file] })
        } catch (err) {
          if (err instanceof DOMException && err.name === 'AbortError') return // closed the share sheet
          throw err
        }
      } else {
        const url = URL.createObjectURL(file)
        const a = document.createElement('a')
        a.href = url
        a.download = name
        document.body.appendChild(a)
        a.click()
        a.remove()
        setTimeout(() => URL.revokeObjectURL(url), 1000)
      }
      markBackedUp()
      last.value = lastBackupAt()
      ui.toast('Backup saved. Keep the file somewhere safe, like Files or iCloud Drive.')
    } catch (err) {
      ui.toast(err instanceof Error ? `Backup failed: ${err.message}` : 'Backup failed.', 'error')
    } finally {
      busy.value = null
    }
  }

  /** Ask for a backup file, show what is in it, and restore it after confirmation. True when restored. */
  async function restore(): Promise<boolean> {
    if (busy.value) return false
    const picked = await pickFile()
    if (!picked) return false
    busy.value = 'restore'
    try {
      const { file, summary } = parseBackup(await picked.text())
      const when = summary.exportedAt ? ` from ${formatLongDate(toDateKey(new Date(summary.exportedAt)))}` : ''
      const parts = [
        `${summary.trips} trip${summary.trips === 1 ? '' : 's'}`,
        `${summary.expenses} expense${summary.expenses === 1 ? '' : 's'}`,
        `${summary.plans} plan${summary.plans === 1 ? '' : 's'}`,
      ]
      if (summary.receipts) parts.push(`${summary.receipts} receipt photo${summary.receipts === 1 ? '' : 's'}`)
      const ok = await ui.confirm({
        title: `Restore this backup${when}?`,
        message:
          `It has ${parts.join(', ')}. Records with the same id are replaced by the ones in the backup; nothing else on this device is deleted.` +
          (summary.skipped ? ` ${summary.skipped} damaged record${summary.skipped === 1 ? ' is' : 's are'} left out.` : ''),
        confirmLabel: 'Restore',
      })
      if (!ok) return false
      await restoreBackup(file)
      await reloadStores()
      ui.toast(`Restored ${parts.join(', ')}.`)
      return true
    } catch (err) {
      ui.toast(err instanceof Error ? err.message : 'Could not restore this file.', 'error')
      return false
    } finally {
      busy.value = null
    }
  }

  return { busy, last, backUp, restore }
}

async function reloadStores() {
  await useSettingsStore().load()
  await Promise.all([useExpensesStore().load(), usePlansStore().load(), useRatesStore().load()])
  await useTripsStore().load()
}

function pickFile(): Promise<File | null> {
  return new Promise((resolve) => {
    const input = document.createElement('input')
    input.type = 'file'
    input.accept = 'application/json,.json'
    input.addEventListener('change', () => resolve(input.files?.[0] ?? null), { once: true })
    input.addEventListener('cancel', () => resolve(null), { once: true })
    input.click()
  })
}
