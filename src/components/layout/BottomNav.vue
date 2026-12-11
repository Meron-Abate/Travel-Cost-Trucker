<script setup lang="ts">
import { NAV_ITEMS } from '@/constants/navigation'
import AppIcon from '@/components/ui/AppIcon.vue'
</script>

<template>
  <nav
    class="fixed inset-x-0 bottom-0 z-30 border-t border-white/[0.06] bg-midnight/70 pb-[env(safe-area-inset-bottom)] backdrop-blur-xl"
    aria-label="Main"
  >
    <div class="grid grid-cols-6 px-1">
      <RouterLink
        v-for="item in NAV_ITEMS"
        :key="item.to"
        v-slot="{ isActive, href, navigate }"
        :to="item.to"
        custom
      >
        <a
          :href="href"
          class="flex h-16 flex-col items-center justify-center gap-1 text-[10.5px] font-medium"
          :class="isActive ? 'text-lime' : 'text-muted'"
          :aria-current="isActive ? 'page' : undefined"
          @click="navigate"
        >
          <span class="flex h-7 w-11 items-center justify-center rounded-full transition-colors" :class="{ 'bg-lime/15': isActive }">
            <AppIcon :name="item.icon" :size="19" />
          </span>
          {{ item.short }}
        </a>
      </RouterLink>
    </div>
  </nav>
</template>
