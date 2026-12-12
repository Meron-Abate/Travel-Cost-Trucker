<script setup lang="ts">
import { computed, nextTick, onBeforeUnmount, onMounted, ref, watch } from 'vue'
import { useRoute } from 'vue-router'
import { useUiStore } from '@/stores/ui'
import { tourTarget, useTour } from '@/composables/useTour'
import { tourForRoute } from '@/services/tours'
import AppIcon from './AppIcon.vue'

/**
 * Guided tour: dims the page, cuts a spotlight around one feature and explains it in a card.
 * Starts by itself the first time each page opens (unless tours are off).
 */
const route = useRoute()
const ui = useUiStore()
const tour = useTour()

const rect = ref<DOMRect | null>(null)
const card = ref<HTMLElement | null>(null)
const cardPos = ref<{ top: number; left: number; width: number } | null>(null)

const isWelcome = computed(() => !!tour.active.value?.welcome && tour.index.value === 0 && !tour.step.value?.target)
/** "Step 2 of 10", not counting the welcome card. */
const counter = computed(() => {
  const offset = tour.active.value?.welcome && !tour.steps.value[0]?.target ? 1 : 0
  return { n: tour.index.value + 1 - offset, of: tour.steps.value.length - offset }
})
const last = computed(() => tour.index.value === tour.steps.value.length - 1)

const busyElsewhere = () =>
  ui.expenseSheet.open || ui.planSheet.open || ui.tripSheet.open || !!ui.confirmRequest

// ---------- start by itself ----------
let timer: ReturnType<typeof setTimeout> | undefined
watch(
  () => route.name,
  (name) => {
    clearTimeout(timer)
    if (tour.active.value) void tour.finish() // left the page mid-tour
    const t = tourForRoute(name as string)
    if (!t || route.meta.bare || !tour.enabled.value || tour.seen(t.id)) return
    timer = setTimeout(() => {
      if (route.name !== name || tour.active.value || busyElsewhere()) return
      tour.start(t)
    }, 900)
  },
  { immediate: true },
)

// ---------- place the spotlight and the card ----------
const PAD = 8
const MARGIN = 12

function measure() {
  const target = tour.step.value?.target ? tourTarget(tour.step.value.target) : null
  if (!target) {
    rect.value = null
  } else {
    const r = target.getBoundingClientRect()
    // Keep the spotlight on screen for elements taller than the screen.
    const top = Math.max(r.top - PAD, MARGIN)
    const bottom = Math.min(r.bottom + PAD, window.innerHeight - MARGIN)
    rect.value = new DOMRect(r.left - PAD, top, r.width + PAD * 2, Math.max(0, bottom - top))
  }
  placeCard()
}

function placeCard() {
  const vw = window.innerWidth
  const vh = window.innerHeight
  const width = Math.min(360, vw - MARGIN * 2)
  const h = card.value?.offsetHeight ?? 200
  const r = rect.value
  if (!r) {
    cardPos.value = { top: Math.max(MARGIN, (vh - h) / 2), left: (vw - width) / 2, width }
    return
  }
  let top: number
  if (vh - r.bottom >= h + MARGIN * 2) top = r.bottom + MARGIN
  else if (r.top >= h + MARGIN * 2) top = r.top - h - MARGIN
  else top = vh - h - MARGIN // no room either side: dock at the bottom
  const left = Math.min(Math.max(r.left + r.width / 2 - width / 2, MARGIN), vw - width - MARGIN)
  cardPos.value = { top, left, width }
}

async function show() {
  if (!tour.step.value) return
  const target = tour.step.value.target ? tourTarget(tour.step.value.target) : null
  if (target) {
    const reduce = window.matchMedia?.('(prefers-reduced-motion: reduce)').matches
    target.scrollIntoView({ block: 'center', behavior: reduce ? 'auto' : 'smooth' })
  }
  await nextTick()
  measure()
  // Again once smooth scrolling has settled.
  setTimeout(measure, 380)
  card.value?.focus({ preventScroll: true })
}

watch(
  () => [tour.active.value, tour.index.value] as const,
  ([active]) => {
    if (active) void show()
    else rect.value = null
  },
)

function onViewportChange() {
  if (tour.active.value) measure()
}
onMounted(() => {
  window.addEventListener('resize', onViewportChange)
  window.addEventListener('keydown', onKey)
  window.addEventListener('scroll', onViewportChange, { passive: true, capture: true })
})
onBeforeUnmount(() => {
  clearTimeout(timer)
  window.removeEventListener('resize', onViewportChange)
  window.removeEventListener('keydown', onKey)
  window.removeEventListener('scroll', onViewportChange, true)
})

function onKey(e: KeyboardEvent) {
  if (!tour.active.value) return
  if (e.key === 'Escape') {
    e.preventDefault()
    void tour.finish()
  } else if (e.key === 'ArrowRight') {
    e.preventDefault()
    tour.next()
  } else if (e.key === 'ArrowLeft') {
    e.preventDefault()
    tour.back()
  }
}
</script>

<template>
  <Teleport to="body">
    <div v-if="tour.active.value && tour.step.value" class="fixed inset-0 z-[70]">
      <!-- Dim everything except the spotlight; clicks outside the card do nothing -->
      <div v-if="rect" class="tour-hole" :style="{ top: `${rect.top}px`, left: `${rect.left}px`, width: `${rect.width}px`, height: `${rect.height}px` }" />
      <div v-else class="tour-dim absolute inset-0" />
      <div class="absolute inset-0" aria-hidden="true" />

      <div
        ref="card"
        role="dialog"
        aria-modal="true"
        aria-labelledby="tour-title"
        aria-describedby="tour-body"
        tabindex="-1"
        class="tour-card fixed rounded-2xl p-4 outline-none sm:p-5"
        :style="cardPos ? { top: `${cardPos.top}px`, left: `${cardPos.left}px`, width: `${cardPos.width}px` } : { visibility: 'hidden' }"
      >
        <div class="mb-2 flex items-center justify-between gap-3">
          <span v-if="isWelcome" class="flex size-9 items-center justify-center rounded-xl bg-electric/15 text-electric">
            <AppIcon name="plane" :size="18" />
          </span>
          <span v-else class="text-[11px] font-semibold tracking-wide text-electric uppercase">
            Step {{ counter.n }} of {{ counter.of }}
          </span>
          <button type="button" class="icon-btn size-8" aria-label="Close tour" @click="tour.finish()">
            <AppIcon name="close" :size="16" />
          </button>
        </div>
        <h2 id="tour-title" class="text-base font-semibold">{{ tour.step.value.title }}</h2>
        <p id="tour-body" class="mt-1 text-sm leading-relaxed text-muted">{{ tour.step.value.body }}</p>

        <!-- Welcome: take it, skip it, or no tours at all -->
        <div v-if="isWelcome" class="mt-4 space-y-2">
          <button type="button" class="btn btn-primary w-full" @click="tour.next()">Show me around</button>
          <div class="grid grid-cols-2 gap-2">
            <button type="button" class="btn btn-secondary" @click="tour.finish()">Skip for now</button>
            <button type="button" class="btn btn-ghost" @click="tour.turnOff()">No tours, thanks</button>
          </div>
        </div>

        <template v-else>
          <div v-if="counter.of > 1" class="mt-3 flex gap-1" aria-hidden="true">
            <span
              v-for="i in counter.of"
              :key="i"
              class="h-1 flex-1 rounded-full transition-colors"
              :class="i <= counter.n ? 'bg-electric' : 'bg-line'"
            />
          </div>
          <div class="mt-4 flex items-center justify-between gap-2">
            <button type="button" class="text-xs font-medium text-muted hover:text-cloud" @click="tour.turnOff()">Turn off tours</button>
            <div class="flex gap-2">
              <button v-if="counter.n > 1" type="button" class="btn btn-secondary btn-sm" @click="tour.back()">Back</button>
              <button type="button" class="btn btn-primary btn-sm" @click="tour.next()">{{ last ? 'Done' : 'Next' }}</button>
            </div>
          </div>
        </template>
      </div>
    </div>
  </Teleport>
</template>

<style scoped>
.tour-hole {
  position: fixed;
  border-radius: 1.1rem;
  box-shadow:
    0 0 0 2px var(--color-electric),
    0 0 0 200vmax rgb(3 7 15 / 0.72);
  transition:
    top 0.25s ease,
    left 0.25s ease,
    width 0.25s ease,
    height 0.25s ease;
  pointer-events: none;
}
.tour-dim {
  background: rgb(3 7 15 / 0.72);
}
.tour-card {
  background: var(--color-navy);
  border: 1px solid color-mix(in srgb, var(--color-electric) 30%, var(--color-line));
  box-shadow: 0 24px 60px -20px rgb(0 0 0 / 0.7);
  transition:
    top 0.25s ease,
    left 0.25s ease;
}
@media (prefers-reduced-motion: reduce) {
  .tour-hole,
  .tour-card {
    transition: none;
  }
}
</style>
