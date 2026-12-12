import { defineStore } from 'pinia'
import { computed, ref } from 'vue'
import { expenseRepo, tripRepo } from '@/db/repositories'
import { createId } from '@/services/id'
import { isValidDateKey, tripStatus } from '@/services/dates'
import { buildSampleTrip } from '@/services/sampleData'
import type { Trip, TripInput } from '@/types'
import { useSettingsStore } from './settings'
import { useExpensesStore } from './expenses'
import { usePlansStore } from './plans'

export const useTripsStore = defineStore('trips', () => {
  const trips = ref<Trip[]>([])
  const settings = useSettingsStore()

  const currentTrip = computed(() => trips.value.find((t) => t.id === settings.currentTripId) ?? null)

  const sortedTrips = computed(() => {
    const order = { active: 0, upcoming: 1, completed: 2 }
    return [...trips.value].sort(
      (a, b) => order[tripStatus(a)] - order[tripStatus(b)] || b.startDate.localeCompare(a.startDate),
    )
  })

  const hasSampleData = computed(() => trips.value.some((t) => t.isSample))

  async function load() {
    // Trips created before local currencies existed default to their budget currency.
    trips.value = (await tripRepo.all()).map((t) => ({ ...t, localCurrency: t.localCurrency ?? t.currency }))
    if (!currentTrip.value) await selectTrip(sortedTrips.value[0]?.id ?? null)
  }

  async function selectTrip(id: string | null) {
    if (settings.currentTripId !== id) await settings.update({ currentTripId: id })
  }

  /** A trip ends on or after the day it starts; the form prevents it, this guards every other path. */
  function checkDates(input: TripInput) {
    if (!isValidDateKey(input.startDate) || !isValidDateKey(input.endDate)) throw new Error('Choose start and end dates.')
    if (input.endDate < input.startDate) throw new Error('The start date cannot be after the end date.')
  }

  async function createTrip(input: TripInput): Promise<Trip> {
    checkDates(input)
    const now = new Date().toISOString()
    const trip: Trip = { ...input, name: input.name.trim(), destination: input.destination.trim(), id: createId(), createdAt: now, updatedAt: now }
    await tripRepo.put(trip)
    trips.value.push(trip)
    await selectTrip(trip.id)
    return trip
  }

  async function updateTrip(id: string, input: TripInput) {
    const existing = trips.value.find((t) => t.id === id)
    if (!existing) throw new Error('Trip not found.')
    checkDates(input)
    const expenses = useExpensesStore()
    if (input.currency !== existing.currency && expenses.forTrip(id).length > 0) {
      // Stored converted amounts are in the trip currency; changing it would silently corrupt totals.
      throw new Error('The trip currency cannot change once expenses are recorded.')
    }
    const updated: Trip = { ...existing, ...input, name: input.name.trim(), destination: input.destination.trim(), updatedAt: new Date().toISOString() }
    await tripRepo.put(updated)
    trips.value = trips.value.map((t) => (t.id === id ? updated : t))
  }

  async function deleteTrip(id: string) {
    await tripRepo.remove(id)
    trips.value = trips.value.filter((t) => t.id !== id)
    useExpensesStore().dropTripFromMemory(id)
    usePlansStore().dropTripFromMemory(id)
    if (settings.currentTripId === id) await selectTrip(sortedTrips.value[0]?.id ?? null)
  }

  async function loadSampleTrip(): Promise<Trip> {
    const { trip, expenses, plans } = buildSampleTrip()
    await tripRepo.put(trip)
    await expenseRepo.putMany(expenses)
    trips.value.push(trip)
    useExpensesStore().addToMemory(expenses)
    await usePlansStore().addMany(plans)
    await selectTrip(trip.id)
    return trip
  }

  async function removeSampleData() {
    for (const trip of trips.value.filter((t) => t.isSample)) await deleteTrip(trip.id)
    await useExpensesStore().removeSampleExpenses()
  }

  return {
    trips,
    currentTrip,
    sortedTrips,
    hasSampleData,
    load,
    selectTrip,
    createTrip,
    updateTrip,
    deleteTrip,
    loadSampleTrip,
    removeSampleData,
  }
})
