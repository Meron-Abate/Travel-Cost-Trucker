import { defineStore } from 'pinia'
import { computed, ref } from 'vue'
import { planRepo } from '@/db/repositories'
import { buildPlan, sortPlans } from '@/services/plans'
import type { PlanInput, PlanItem } from '@/types'
import { useSettingsStore } from './settings'

export const usePlansStore = defineStore('plans', () => {
  const plans = ref<PlanItem[]>([])
  const settings = useSettingsStore()

  /** Plans of the selected trip: open items by priority, then done items. */
  const current = computed(() => sortPlans(plans.value.filter((p) => p.tripId === settings.currentTripId)))

  const byId = (id: string) => plans.value.find((p) => p.id === id) ?? null

  async function load() {
    plans.value = await planRepo.all()
  }

  async function addPlan(input: PlanInput): Promise<PlanItem> {
    if (!input.title.trim()) throw new Error('Give it a name.')
    const plan = buildPlan(input)
    await planRepo.put(plan)
    plans.value.push(plan)
    return plan
  }

  async function updatePlan(id: string, input: PlanInput): Promise<PlanItem> {
    const existing = byId(id)
    if (!existing) throw new Error('Item not found.')
    if (!input.title.trim()) throw new Error('Give it a name.')
    const plan = buildPlan(input, existing)
    await planRepo.put(plan)
    plans.value = plans.value.map((p) => (p.id === id ? plan : p))
    return plan
  }

  async function setDone(id: string, done: boolean) {
    const existing = byId(id)
    if (!existing) return
    const plan: PlanItem = { ...existing, done, doneAt: done ? new Date().toISOString() : null, updatedAt: new Date().toISOString() }
    plans.value = plans.value.map((p) => (p.id === id ? plan : p))
    await planRepo.put(plan)
  }

  async function deletePlan(id: string) {
    await planRepo.remove(id)
    plans.value = plans.value.filter((p) => p.id !== id)
  }

  async function addMany(list: PlanItem[]) {
    await planRepo.putMany(list)
    plans.value.push(...list)
  }

  function dropTripFromMemory(tripId: string) {
    plans.value = plans.value.filter((p) => p.tripId !== tripId)
  }

  return { plans, current, byId, load, addPlan, updatePlan, setDone, deletePlan, addMany, dropTripFromMemory }
})
