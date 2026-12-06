<script setup lang="ts">
import { NAV_ITEMS } from '@/constants/navigation'
import AppIcon from '@/components/ui/AppIcon.vue'
import BrandMark from './BrandMark.vue'
import RateStatusLine from './RateStatusLine.vue'
</script>

<template>
  <aside class="fixed inset-y-0 left-0 z-30 w-64 flex-col border-r border-line bg-midnight px-4 py-5">
    <BrandMark class="px-2" />
    <nav class="mt-8 flex flex-col gap-1" aria-label="Main">
      <RouterLink
        v-for="item in NAV_ITEMS"
        :key="item.to"
        :to="item.to"
        class="flex h-10 items-center gap-3 rounded-xl px-3 text-sm font-medium text-muted transition-colors hover:bg-navy hover:text-cloud"
        active-class="!bg-navy !text-cloud ring-1 ring-line"
      >
        <AppIcon :name="item.icon" />
        {{ item.label }}
      </RouterLink>
    </nav>
    <div class="mt-auto rounded-xl border border-line p-3">
      <RateStatusLine />
    </div>
  </aside>
</template>
