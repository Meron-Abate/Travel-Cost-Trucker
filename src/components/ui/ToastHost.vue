<script setup lang="ts">
import { useUiStore } from '@/stores/ui'
import AppIcon from './AppIcon.vue'

const ui = useUiStore()
</script>

<template>
  <div
    class="pointer-events-none fixed inset-x-0 bottom-24 z-[60] flex flex-col items-center gap-2 px-4 md:bottom-6 md:items-end md:px-6"
    aria-live="polite"
  >
    <TransitionGroup name="fade">
      <div
        v-for="t in ui.toasts"
        :key="t.id"
        class="pointer-events-auto flex max-w-sm items-center gap-3 rounded-xl border bg-navy-2 px-4 py-3 text-sm shadow-xl"
        :class="t.tone === 'error' ? 'border-danger/40' : t.tone === 'warn' ? 'border-warn/50' : 'border-line'"
        :role="t.tone === 'error' || t.tone === 'warn' ? 'alert' : 'status'"
      >
        <AppIcon
          :name="t.tone === 'error' || t.tone === 'warn' ? 'alert' : 'check'"
          :class="t.tone === 'error' ? 'text-danger' : t.tone === 'warn' ? 'text-warn' : t.tone === 'info' ? 'text-electric' : 'text-lime'"
        />
        <span class="flex-1">{{ t.message }}</span>
        <button class="text-muted hover:text-cloud" aria-label="Dismiss" @click="ui.dismissToast(t.id)">
          <AppIcon name="close" :size="16" />
        </button>
      </div>
    </TransitionGroup>
  </div>
</template>
