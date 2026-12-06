<script setup lang="ts">
import { computed } from 'vue'
import { useUiStore } from '@/stores/ui'
import { useSettingsStore } from '@/stores/settings'
import { useOnline } from '@/composables/useOnline'
import { toggleAppearance } from '@/composables/useTheme'
import AppIcon from '@/components/ui/AppIcon.vue'
import TripSwitcher from './TripSwitcher.vue'

const ui = useUiStore()
const settings = useSettingsStore()
const online = useOnline()
const isBright = computed(() => settings.settings.appearance === 'bright')
</script>

<template>
  <header class="sticky top-0 z-20 border-b border-line bg-midnight/90 pt-[env(safe-area-inset-top)] backdrop-blur">
    <div class="mx-auto flex h-16 max-w-6xl items-center gap-2 px-4 sm:gap-3 md:px-8">
      <TripSwitcher class="min-w-0 flex-1" />
      <span
        v-if="!online"
        class="flex h-8 items-center gap-1.5 rounded-lg bg-warn/10 px-2.5 text-xs font-medium text-warn"
        role="status"
      >
        <AppIcon name="wifiOff" :size="14" />
        <span class="hidden sm:inline">Offline — saved rates in use</span>
      </span>
      <button
        type="button"
        class="icon-btn size-10 border border-line"
        :aria-label="isBright ? 'Switch to dark mode' : 'Switch to bright mode'"
        :title="isBright ? 'Dark mode' : 'Bright mode'"
        @click="toggleAppearance()"
      >
        <AppIcon :name="isBright ? 'moon' : 'sun'" :size="18" />
      </button>
      <button type="button" class="btn btn-primary h-10 px-3 sm:px-4" @click="ui.openNewExpense()">
        <AppIcon name="plus" />
        <span class="hidden sm:inline">Add expense</span>
        <span class="sr-only sm:hidden">Add expense</span>
      </button>
    </div>
  </header>
</template>
