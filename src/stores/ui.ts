import { defineStore } from 'pinia'
import { ref } from 'vue'
import type { ExpenseDraft } from '@/types'

export interface Toast {
  id: number
  message: string
  tone: 'success' | 'error' | 'info' | 'warn'
}

interface ConfirmRequest {
  title: string
  message: string
  confirmLabel: string
  cancelLabel: string
  danger: boolean
  resolve: (ok: boolean) => void
}

export const useUiStore = defineStore('ui', () => {
  const toasts = ref<Toast[]>([])
  let toastSeq = 0

  function toast(message: string, tone: Toast['tone'] = 'success') {
    const id = ++toastSeq
    toasts.value.push({ id, message, tone })
    setTimeout(() => dismissToast(id), tone === 'error' || tone === 'warn' ? 7000 : 3500)
  }

  function dismissToast(id: number) {
    toasts.value = toasts.value.filter((t) => t.id !== id)
  }

  // Expense sheet (global, so any screen can open it)
  const expenseSheet = ref<{ open: boolean; editingId: string | null; draft: ExpenseDraft | null; key: number }>({
    open: false,
    editingId: null,
    draft: null,
    key: 0,
  })

  function openNewExpense(draft: ExpenseDraft | null = null) {
    expenseSheet.value = { open: true, editingId: null, draft, key: expenseSheet.value.key + 1 }
  }

  function openEditExpense(id: string) {
    expenseSheet.value = { open: true, editingId: id, draft: null, key: expenseSheet.value.key + 1 }
  }

  function closeExpenseSheet() {
    expenseSheet.value = { ...expenseSheet.value, open: false }
  }

  // Plan edit sheet
  const planSheet = ref<{ open: boolean; editingId: string | null; key: number }>({ open: false, editingId: null, key: 0 })
  const openPlanEditor = (id: string | null) => (planSheet.value = { open: true, editingId: id, key: planSheet.value.key + 1 })
  const closePlanEditor = () => (planSheet.value = { ...planSheet.value, open: false })

  // Trip edit sheet
  const tripSheet = ref<{ open: boolean; tripId: string | null }>({ open: false, tripId: null })
  const openTripEditor = (tripId: string) => (tripSheet.value = { open: true, tripId })
  const closeTripEditor = () => (tripSheet.value = { open: false, tripId: null })

  // Confirmation dialog
  const confirmRequest = ref<ConfirmRequest | null>(null)

  function confirm(opts: {
    title: string
    message: string
    confirmLabel?: string
    cancelLabel?: string
    danger?: boolean
  }): Promise<boolean> {
    confirmRequest.value?.resolve(false)
    return new Promise((resolve) => {
      confirmRequest.value = {
        title: opts.title,
        message: opts.message,
        confirmLabel: opts.confirmLabel ?? 'Confirm',
        cancelLabel: opts.cancelLabel ?? 'Cancel',
        danger: opts.danger ?? false,
        resolve,
      }
    })
  }

  function settleConfirm(ok: boolean) {
    confirmRequest.value?.resolve(ok)
    confirmRequest.value = null
  }

  return {
    toasts,
    toast,
    dismissToast,
    expenseSheet,
    openNewExpense,
    openEditExpense,
    closeExpenseSheet,
    planSheet,
    openPlanEditor,
    closePlanEditor,
    tripSheet,
    openTripEditor,
    closeTripEditor,
    confirmRequest,
    confirm,
    settleConfirm,
  }
})
