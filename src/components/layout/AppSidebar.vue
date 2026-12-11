<script setup lang="ts">
import { NAV_ITEMS } from '@/constants/navigation'
import AppIcon from '@/components/ui/AppIcon.vue'
import BrandMark from './BrandMark.vue'
import RateStatusLine from './RateStatusLine.vue'
import ScenicScene from './ScenicScene.vue'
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

    <!-- Dusk landscape behind the status box -->
    <ScenicScene class="pointer-events-none absolute inset-x-0 bottom-0 h-[46%] w-full" />

    <div class="relative z-10 mt-auto rounded-2xl border border-white/[0.08] bg-midnight/55 p-3 backdrop-blur-md">
      <RateStatusLine />
    </div>
  </aside>
</template>
