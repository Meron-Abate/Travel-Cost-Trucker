<script setup lang="ts">
import { computed } from 'vue'
import { NAV_ITEMS } from '@/constants/navigation'
import { useSettingsStore } from '@/stores/settings'
import AppIcon from '@/components/ui/AppIcon.vue'
import BrandMark from './BrandMark.vue'
import RateStatusLine from './RateStatusLine.vue'
import ScenicScene from './ScenicScene.vue'
import DayScene from './DayScene.vue'

const settings = useSettingsStore()
const name = computed(() => settings.settings.displayName.trim())
</script>

<template>
  <aside
    class="sidebar fixed inset-y-3 left-3 z-30 w-60 flex-col overflow-hidden rounded-3xl border border-white/[0.07] bg-navy/60 px-3 py-5 shadow-[0_20px_60px_-20px_rgb(0_0_0/0.9)] backdrop-blur-xl"
  >
    <BrandMark class="px-3" />
    <nav class="relative z-10 mt-8 flex flex-col gap-1" aria-label="Main">
      <RouterLink
        v-for="item in NAV_ITEMS"
        :key="item.to"
        :to="item.to"
        class="flex h-11 items-center gap-3 rounded-xl px-3 text-sm font-medium text-muted transition-colors hover:bg-white/[0.04] hover:text-cloud"
        active-class="nav-active"
      >
        <AppIcon :name="item.icon" />
        {{ item.label }}
      </RouterLink>
    </nav>

    <!-- Scenery fills the free space: dusk lake at night, a plane over the city by day -->
    <div class="relative -mx-3 mt-4 min-h-0 flex-1 [mask-image:linear-gradient(to_bottom,transparent,black_10%,black_72%,transparent)]" aria-hidden="true">
      <ScenicScene class="night-only absolute inset-x-0 bottom-0 h-full max-h-80 w-full" />
      <DayScene class="day-only absolute inset-x-0 bottom-0 h-full max-h-80 w-full" />
    </div>

    <div class="relative z-10 px-2 pt-3">
      <p class="text-sm font-semibold">Dream. Plan. Travel.</p>
      <p class="text-[11px] text-muted">Track your journey, your way.</p>
    </div>
    <div class="relative z-10 mt-3 rounded-2xl border border-white/[0.08] bg-midnight/55 p-3 backdrop-blur-md">
      <RateStatusLine />
    </div>
    <RouterLink
      to="/settings"
      class="relative z-10 mt-2 flex items-center gap-2.5 rounded-xl px-2 py-2 text-sm hover:bg-white/[0.04]"
      :aria-label="name ? `${name}: settings` : 'Add your name in Settings'"
    >
      <span class="flex size-8 shrink-0 items-center justify-center rounded-full bg-[#1b3a6b] text-xs font-bold text-white">
        {{ name ? name.charAt(0).toUpperCase() : '?' }}
      </span>
      <span class="min-w-0 flex-1 truncate font-medium" :class="{ 'text-muted': !name }">{{ name || 'Add your name' }}</span>
      <AppIcon name="chevronRight" :size="16" class="shrink-0 text-muted" />
    </RouterLink>
  </aside>
</template>
