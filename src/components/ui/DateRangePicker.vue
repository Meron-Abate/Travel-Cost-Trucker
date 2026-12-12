<script setup lang="ts">
import { computed, nextTick, onBeforeUnmount, ref, watch } from 'vue'
import { addDays, daysInclusive, isValidDateKey, parseDateKey, toDateKey } from '@/services/dates'
import AppIcon from '@/components/ui/AppIcon.vue'

/**
 * Trip dates as a boarding-pass style range calendar: pick the departure day, then the return
 * day; the trip lights up in between. Dates change only when both ends are chosen, so the form
 * never holds a start after the end.
 */
const start = defineModel<string>('start', { required: true })
const end = defineModel<string>('end', { required: true })
const props = defineProps<{ id?: string; invalid?: boolean }>()

const today = toDateKey()
const open = ref(false)
const mode = ref<'start' | 'end'>('start')
const draftStart = ref<string | null>(null)
const draftEnd = ref<string | null>(null)
const hover = ref<string | null>(null)
const focused = ref(today)
/** First day of the left-hand month, YYYY-MM-01. */
const view = ref(monthOf(today))
const root = ref<HTMLElement | null>(null)

function monthOf(key: string): string {
  return key.slice(0, 8) + '01'
}
function shiftMonth(key: string, by: number): string {
  const d = parseDateKey(key)
  return toDateKey(new Date(d.getFullYear(), d.getMonth() + by, 1))
}

const valid = computed(() => isValidDateKey(start.value) && isValidDateKey(end.value) && end.value >= start.value)
const days = computed(() => (valid.value ? daysInclusive(start.value, end.value) : 0))

const fmtDay = new Intl.DateTimeFormat(undefined, { day: 'numeric', month: 'short' })
const fmtWeekday = new Intl.DateTimeFormat(undefined, { weekday: 'short' })
const fmtYear = new Intl.DateTimeFormat(undefined, { year: 'numeric' })
const fmtMonth = new Intl.DateTimeFormat(undefined, { month: 'long', year: 'numeric' })
const fmtFull = new Intl.DateTimeFormat(undefined, { weekday: 'long', day: 'numeric', month: 'long', year: 'numeric' })

function tile(key: string) {
  if (!isValidDateKey(key)) return { day: 'Pick a date', weekday: '', year: '' }
  const d = parseDateKey(key)
  return { day: fmtDay.format(d), weekday: fmtWeekday.format(d), year: fmtYear.format(d) }
}

/** Monday-first weekday names: Mo Tu We … */
const weekdays = Array.from({ length: 7 }, (_, i) => fmtWeekday.format(new Date(2024, 0, 1 + i)).slice(0, 2))

function monthGrid(first: string) {
  const d = parseDateKey(first)
  const offset = (d.getDay() + 6) % 7
  const count = new Date(d.getFullYear(), d.getMonth() + 1, 0).getDate()
  const cells: (string | null)[] = Array.from({ length: offset }, () => null)
  for (let i = 0; i < count; i++) cells.push(addDays(first, i))
  return { key: first, label: fmtMonth.format(d), cells }
}
const months = computed(() => [monthGrid(view.value), monthGrid(shiftMonth(view.value, 1))])

/** The range to paint: the draft while choosing, the saved dates otherwise. */
const shown = computed(() => {
  if (!open.value) return { from: start.value, to: end.value }
  const from = draftStart.value
  if (!from) return { from: start.value, to: end.value }
  const to = draftEnd.value ?? (mode.value === 'end' && hover.value && hover.value >= from ? hover.value : null)
  return { from, to }
})

function dayClass(key: string) {
  const { from, to } = shown.value
  const isStart = key === from
  const isEnd = !!to && key === to
  const inside = !!to && key > from && key < to
  return {
    'cal-end': isStart || isEnd,
    'cal-in': inside,
    'cal-band-right': isStart && !!to && to > from,
    'cal-band-left': isEnd && to! > from,
    'cal-today': key === today,
  }
}

const status = computed(() => {
  if (!open.value) return ''
  if (mode.value === 'start') return 'Pick your departure day'
  const from = draftStart.value!
  const to = draftEnd.value ?? hover.value
  if (to && to >= from) {
    const n = daysInclusive(from, to)
    return `${n} day${n === 1 ? '' : 's'} · ${n - 1} night${n === 2 ? '' : 's'}`
  }
  return 'Now pick your return day'
})

function show(which: 'start' | 'end') {
  mode.value = which === 'end' && valid.value ? 'end' : 'start'
  draftStart.value = mode.value === 'end' ? start.value : null
  draftEnd.value = null
  const anchor = which === 'end' && valid.value ? end.value : isValidDateKey(start.value) ? start.value : today
  focused.value = anchor
  view.value = monthOf(which === 'end' && valid.value ? start.value : anchor)
  if (which === 'end' && valid.value && monthOf(end.value) > shiftMonth(view.value, 1)) view.value = monthOf(end.value)
  open.value = true
  void nextTick(focusDay)
}

function close() {
  open.value = false
  hover.value = null
}

function pick(key: string) {
  focused.value = key
  if (mode.value === 'start' || !draftStart.value || key < draftStart.value) {
    draftStart.value = key
    draftEnd.value = null
    mode.value = 'end'
    return
  }
  commit(draftStart.value, key)
}

function commit(from: string, to: string) {
  start.value = from
  end.value = to
  close()
  void nextTick(() => document.getElementById(`${baseId}-end`)?.focus())
}

const quick = [
  { label: 'Weekend', days: 3 },
  { label: '1 week', days: 7 },
  { label: '10 days', days: 10 },
  { label: '2 weeks', days: 14 },
]
function quickPick(n: number) {
  const from = draftStart.value ?? (isValidDateKey(start.value) ? start.value : today)
  commit(from, addDays(from, n - 1))
}

// Keyboard: arrows move a day / week, PageUp/PageDown a month, Escape closes.
function onKey(e: KeyboardEvent) {
  const moves: Record<string, number> = { ArrowLeft: -1, ArrowRight: 1, ArrowUp: -7, ArrowDown: 7 }
  if (e.key in moves) {
    e.preventDefault()
    moveFocus(addDays(focused.value, moves[e.key]!))
  } else if (e.key === 'PageUp' || e.key === 'PageDown') {
    e.preventDefault()
    const d = parseDateKey(focused.value)
    const target = new Date(d.getFullYear(), d.getMonth() + (e.key === 'PageUp' ? -1 : 1), 1)
    const last = new Date(target.getFullYear(), target.getMonth() + 1, 0).getDate()
    target.setDate(Math.min(d.getDate(), last))
    moveFocus(toDateKey(target))
  } else if (e.key === 'Escape') {
    e.preventDefault()
    close()
    document.getElementById(`${baseId}-start`)?.focus()
  }
}
function moveFocus(key: string) {
  focused.value = key
  if (mode.value === 'end') hover.value = key
  if (monthOf(key) < view.value) view.value = monthOf(key)
  else if (monthOf(key) > shiftMonth(view.value, 1)) view.value = shiftMonth(monthOf(key), -1)
  void nextTick(focusDay)
}
function focusDay() {
  root.value?.querySelector<HTMLButtonElement>(`[data-day="${focused.value}"]`)?.focus()
}

// Close when clicking outside.
function onPointer(e: PointerEvent) {
  if (root.value && !root.value.contains(e.target as Node)) close()
}
watch(open, (v) => {
  if (v) document.addEventListener('pointerdown', onPointer)
  else document.removeEventListener('pointerdown', onPointer)
})
onBeforeUnmount(() => document.removeEventListener('pointerdown', onPointer))

const baseId = props.id ?? 'trip-dates'
const fullLabel = (key: string) => {
  const parts = [fmtFull.format(parseDateKey(key))]
  if (key === shown.value.from) parts.push('departure')
  if (key === shown.value.to) parts.push('return')
  if (key === today) parts.push('today')
  return parts.join(', ')
}
</script>

<template>
  <div ref="root" class="relative">
    <!-- Boarding-pass summary: Depart → Return -->
    <div
      class="pass grid grid-cols-[1fr_auto_1fr] items-stretch overflow-hidden rounded-2xl border bg-midnight/70 transition-colors"
      :class="invalid ? 'border-danger' : open ? 'border-electric ring-2 ring-electric/25' : 'border-line hover:border-muted/40'"
    >
      <button
        :id="`${baseId}-start`"
        type="button"
        class="pass-side text-left"
        :class="{ 'pass-active': open && mode === 'start' }"
        :aria-expanded="open"
        :aria-controls="`${baseId}-panel`"
        @click="open && mode === 'start' ? close() : show('start')"
      >
        <span class="flex items-center gap-1.5 text-[11px] font-medium tracking-wide text-muted uppercase">
          <AppIcon name="plane" :size="12" class="text-electric" /> Depart
        </span>
        <span class="mt-0.5 block text-base font-semibold text-cloud">{{ tile(start).day }}</span>
        <span class="block text-[11px] text-muted">{{ tile(start).weekday }} {{ tile(start).year }}</span>
      </button>

      <div class="flex flex-col items-center justify-center px-1 text-muted" aria-hidden="true">
        <span class="pass-route relative block h-px w-10 sm:w-16" />
        <span v-if="days" class="num mt-1.5 rounded-full bg-electric/15 px-2 py-0.5 text-[10px] font-semibold whitespace-nowrap text-electric">
          {{ days }} day{{ days === 1 ? '' : 's' }}
        </span>
      </div>

      <button
        :id="`${baseId}-end`"
        type="button"
        class="pass-side text-right"
        :class="{ 'pass-active': open && mode === 'end' }"
        :aria-expanded="open"
        :aria-controls="`${baseId}-panel`"
        @click="open && mode === 'end' ? close() : show('end')"
      >
        <span class="flex items-center justify-end gap-1.5 text-[11px] font-medium tracking-wide text-muted uppercase">
          Return <AppIcon name="plane" :size="12" class="rotate-180 text-electric" />
        </span>
        <span class="mt-0.5 block text-base font-semibold text-cloud">{{ tile(end).day }}</span>
        <span class="block text-[11px] text-muted">{{ tile(end).weekday }} {{ tile(end).year }}</span>
      </button>
    </div>

    <!-- Calendar -->
    <Transition name="cal">
      <div
        v-if="open"
        :id="`${baseId}-panel`"
        role="dialog"
        aria-label="Choose trip dates"
        class="cal-panel @container relative z-20 mt-2 rounded-2xl border border-line p-3 sm:p-4"
        @keydown="onKey"
      >
        <div class="mb-2 flex items-center justify-between">
          <button type="button" class="icon-btn" aria-label="Previous month" @click="view = shiftMonth(view, -1)">
            <AppIcon name="chevronRight" :size="18" class="rotate-180" />
          </button>
          <p class="text-xs font-medium text-muted" aria-live="polite">{{ status }}</p>
          <button type="button" class="icon-btn" aria-label="Next month" @click="view = shiftMonth(view, 1)">
            <AppIcon name="chevronRight" :size="18" />
          </button>
        </div>

        <div class="grid gap-6 @[36rem]:grid-cols-2">
          <div v-for="(m, mi) in months" :key="m.key" :class="mi === 1 ? 'hidden @[36rem]:block' : ''">
            <p class="mb-2 text-center text-sm font-semibold text-cloud">{{ m.label }}</p>
            <div class="grid grid-cols-7 text-center text-[10px] font-medium tracking-wide text-muted uppercase" aria-hidden="true">
              <span v-for="w in weekdays" :key="w" class="py-1">{{ w }}</span>
            </div>
            <div class="grid grid-cols-7 gap-y-1" @mouseleave="hover = null">
              <template v-for="(c, i) in m.cells" :key="c ?? `blank-${i}`">
                <span v-if="!c" />
                <div v-else class="cal-cell" :class="dayClass(c)">
                  <button
                    type="button"
                    class="cal-day num"
                    :data-day="c"
                    :tabindex="c === focused ? 0 : -1"
                    :aria-label="fullLabel(c)"
                    :aria-pressed="c === shown.from || c === shown.to"
                    @click="pick(c)"
                    @mouseenter="mode === 'end' && (hover = c)"
                    @focus="focused = c"
                  >
                    {{ Number(c.slice(8)) }}
                  </button>
                </div>
              </template>
            </div>
          </div>
        </div>

        <div class="mt-3 flex flex-wrap items-center gap-2 border-t border-line pt-3">
          <span class="text-[11px] text-muted">{{ draftStart ? 'Trip length:' : 'From the departure day:' }}</span>
          <button v-for="q in quick" :key="q.days" type="button" class="chip h-8" @click="quickPick(q.days)">
            {{ q.label }}
          </button>
          <button type="button" class="btn btn-ghost btn-sm ml-auto" @click="close">Done</button>
        </div>
      </div>
    </Transition>
  </div>
</template>

<style scoped>
.pass-side {
  padding: 0.6rem 0.85rem;
  transition: background-color 0.15s;
}
.pass-side:hover,
.pass-active {
  background: color-mix(in srgb, var(--color-electric) 10%, transparent);
}
.pass-side:focus-visible {
  outline: 2px solid var(--color-electric);
  outline-offset: -2px;
}
/* Dashed flight route with a dot at each end */
.pass-route {
  background: repeating-linear-gradient(90deg, currentColor 0 4px, transparent 4px 8px);
  opacity: 0.6;
}
.pass-route::before,
.pass-route::after {
  content: '';
  position: absolute;
  top: -2px;
  width: 5px;
  height: 5px;
  border-radius: 9999px;
  background: var(--color-electric);
}
.pass-route::before {
  left: -2px;
}
.pass-route::after {
  right: -2px;
}

.cal-panel {
  background: color-mix(in srgb, var(--color-navy) 92%, transparent);
  backdrop-filter: blur(20px);
  box-shadow: 0 24px 50px -20px rgb(0 0 0 / 0.6);
}

.cal-cell {
  position: relative;
  display: flex;
  justify-content: center;
}
/* The band joining departure and return */
.cal-in {
  background: color-mix(in srgb, var(--color-electric) 16%, transparent);
}
.cal-band-right {
  background: linear-gradient(90deg, transparent 50%, color-mix(in srgb, var(--color-electric) 16%, transparent) 50%);
}
.cal-band-left {
  background: linear-gradient(90deg, color-mix(in srgb, var(--color-electric) 16%, transparent) 50%, transparent 50%);
}
.cal-day {
  position: relative;
  width: 100%;
  max-width: 2.5rem;
  aspect-ratio: 1;
  border-radius: 9999px;
  font-size: 0.8125rem;
  color: var(--color-cloud);
  transition:
    background-color 0.12s,
    color 0.12s,
    transform 0.12s;
}
.cal-day:hover {
  background: color-mix(in srgb, var(--color-electric) 22%, transparent);
}
.cal-day:focus-visible {
  outline: 2px solid var(--color-electric);
  outline-offset: 2px;
}
.cal-in .cal-day:hover {
  background: color-mix(in srgb, var(--color-electric) 30%, transparent);
}
.cal-end .cal-day {
  background: var(--color-electric);
  color: var(--color-midnight);
  font-weight: 700;
  box-shadow: 0 6px 16px -6px var(--color-electric);
}
/* Today: a small dot under the number */
.cal-today .cal-day::after {
  content: '';
  position: absolute;
  bottom: 0.3rem;
  left: 50%;
  width: 4px;
  height: 4px;
  margin-left: -2px;
  border-radius: 9999px;
  background: var(--color-accent);
}
.cal-end.cal-today .cal-day::after {
  background: var(--color-midnight);
}

.cal-enter-active,
.cal-leave-active {
  transition:
    opacity 0.16s ease,
    transform 0.16s ease;
}
.cal-enter-from,
.cal-leave-to {
  opacity: 0;
  transform: translateY(-4px);
}
@media (prefers-reduced-motion: reduce) {
  .cal-enter-active,
  .cal-leave-active {
    transition: none;
  }
}
</style>
