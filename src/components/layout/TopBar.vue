<script setup lang="ts">
import { computed, onBeforeUnmount, onMounted, ref } from 'vue'
import { useRouter } from 'vue-router'
import { useUiStore } from '@/stores/ui'
import { useSettingsStore } from '@/stores/settings'
import { useOnline } from '@/composables/useOnline'
import { toggleAppearance } from '@/composables/useTheme'
import { useTour } from '@/composables/useTour'
import { useRoute } from 'vue-router'
import AppIcon from '@/components/ui/AppIcon.vue'
import TripSwitcher from './TripSwitcher.vue'

const ui = useUiStore()
const settings = useSettingsStore()
const online = useOnline()
const isBright = computed(() => settings.settings.appearance === 'bright')
const router = useRouter()
const route = useRoute()
const tour = useTour()
const pageHasTour = computed(() => tour.hasTour(route.name as string))

// Search: opens Expenses filtered by the text (descriptions, notes, categories, amounts).
const query = ref('')
const searchInput = ref<HTMLInputElement | null>(null)
const isMac = /Mac|iPhone|iPad/.test(navigator.platform)
function search() {
  const q = query.value.trim()
  void router.push({ path: '/expenses', query: q ? { q } : {} })
  query.value = ''
  searchInput.value?.blur()
}
function onKey(e: KeyboardEvent) {
  if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === 'k') {
    e.preventDefault()
    searchInput.value?.focus()
  }
}
onMounted(() => window.addEventListener('keydown', onKey))
onBeforeUnmount(() => window.removeEventListener('keydown', onKey))
</script>

<template>
  <header class="sticky top-0 z-20 border-b border-white/[0.05] bg-midnight/60 pt-[env(safe-area-inset-top)] backdrop-blur-xl">
    <div class="mx-auto flex h-16 max-w-6xl items-center gap-2 px-4 sm:gap-3 md:px-8">
      <TripSwitcher class="min-w-0 flex-1 lg:flex-none" data-tour="trip-switcher" />
      <form class="relative hidden flex-1 lg:block" role="search" @submit.prevent="search">
        <AppIcon name="search" :size="16" class="pointer-events-none absolute top-1/2 left-3.5 -translate-y-1/2 text-muted" />
        <label for="top-search" class="sr-only">Search expenses</label>
        <input
          id="top-search"
          ref="searchInput"
          v-model="query"
          type="search"
          class="h-10 w-full rounded-full border border-white/[0.07] bg-white/[0.04] pr-14 pl-10 text-sm text-cloud placeholder:text-muted/70 focus:border-electric/60 focus:outline-none"
          placeholder="Search your expenses or notes…"
          autocomplete="off"
        />
        <kbd class="pointer-events-none absolute top-1/2 right-3 -translate-y-1/2 rounded-md border border-white/10 px-1.5 py-0.5 text-[10px] font-medium text-muted">
          {{ isMac ? '⌘' : 'Ctrl' }} K
        </kbd>
      </form>
      <RouterLink to="/expenses?search=1" class="icon-btn size-10 border border-line lg:hidden" aria-label="Search expenses">
        <AppIcon name="search" :size="18" />
      </RouterLink>
      <span
        v-if="!online"
        class="flex h-8 items-center gap-1.5 rounded-lg bg-warn/10 px-2.5 text-xs font-medium text-warn"
        role="status"
      >
        <AppIcon name="wifiOff" :size="14" />
        <span class="hidden sm:inline">Offline — saved rates in use</span>
      </span>
      <button
        v-if="pageHasTour"
        type="button"
        class="icon-btn size-10 border border-line"
        data-tour="help"
        aria-label="Tour of this page"
        title="Tour of this page"
        @click="tour.startForRoute(route.name as string)"
      >
        <AppIcon name="help" :size="18" />
      </button>
      <button
        type="button"
        class="icon-btn size-10 border border-line"
        :aria-label="isBright ? 'Switch to dark mode' : 'Switch to bright mode'"
        :title="isBright ? 'Dark mode' : 'Bright mode'"
        @click="toggleAppearance()"
      >
        <AppIcon :name="isBright ? 'moon' : 'sun'" :size="18" />
      </button>
      <button type="button" class="btn btn-primary h-10 px-3 sm:px-4" data-tour="add-expense" @click="ui.openNewExpense()">
        <AppIcon name="plus" />
        <span class="hidden sm:inline">Add expense</span>
        <span class="sr-only sm:hidden">Add expense</span>
      </button>
    </div>
  </header>
</template>
