import { computed, ref } from 'vue'
import { useSettingsStore } from '@/stores/settings'
import { tourForRoute, TOURS, type Tour, type TourStep } from '@/services/tours'

/** The tour on screen, shared by the overlay, the ? button and Settings. */
const active = ref<Tour | null>(null)
/** Steps of the active tour whose element is on screen. */
const steps = ref<TourStep[]>([])
const index = ref(0)

/** The visible element marked data-tour="name" (the sidebar or the bottom bar, whichever shows). */
export function tourTarget(name: string): HTMLElement | null {
  for (const el of document.querySelectorAll<HTMLElement>(`[data-tour="${name}"]`)) {
    const r = el.getBoundingClientRect()
    if (r.width > 0 && r.height > 0) return el
  }
  return null
}

export function useTour() {
  const settings = useSettingsStore()
  const enabled = computed(() => settings.settings.tours.enabled)

  function seen(id: string) {
    return settings.settings.tours.seen.includes(id)
  }

  async function markSeen(id: string) {
    if (seen(id)) return
    await settings.update({ tours: { ...settings.settings.tours, seen: [...settings.settings.tours.seen, id] } })
  }

  /** Start a page's tour. Returns false when there is nothing to show. */
  function start(tour: Tour | null): boolean {
    if (!tour) return false
    const visible = tour.steps.filter((s, i) => !s.target || tourTarget(s.target) || (tour.welcome && i === 0))
    if (!visible.some((s) => s.target)) return false
    active.value = tour
    steps.value = visible
    index.value = 0
    return true
  }

  function startForRoute(route: string | null | undefined): boolean {
    return start(tourForRoute(route))
  }

  /** Close the tour; it counts as seen so it does not come back by itself. */
  async function finish() {
    const t = active.value
    active.value = null
    steps.value = []
    if (t) await markSeen(t.id)
  }

  function next() {
    if (index.value < steps.value.length - 1) index.value++
    else void finish()
  }
  function back() {
    if (index.value > 0) index.value--
  }

  /** "No tours, thanks": close and never start one by itself again. */
  async function turnOff() {
    await finish()
    await settings.update({ tours: { ...settings.settings.tours, enabled: false } })
  }

  async function setEnabled(on: boolean) {
    await settings.update({ tours: { ...settings.settings.tours, enabled: on } })
  }

  /** Every page shows its tour again the next time it opens. */
  async function replayAll() {
    await settings.update({ tours: { enabled: true, seen: [] } })
  }

  return {
    active,
    steps,
    index,
    step: computed(() => steps.value[index.value] ?? null),
    enabled,
    seen,
    start,
    startForRoute,
    next,
    back,
    finish,
    turnOff,
    setEnabled,
    replayAll,
    hasTour: (route: string | null | undefined) => !!tourForRoute(route),
    count: TOURS.length,
  }
}
