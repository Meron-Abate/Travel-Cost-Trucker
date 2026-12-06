<script setup lang="ts">
import { nextTick, onBeforeUnmount, ref, watch } from 'vue'
import AppIcon from './AppIcon.vue'

const props = withDefaults(defineProps<{ open: boolean; title: string; width?: 'md' | 'lg' }>(), { width: 'md' })
const emit = defineEmits<{ close: [] }>()
const panel = ref<HTMLElement | null>(null)
let previouslyFocused: HTMLElement | null = null

function onKey(e: KeyboardEvent) {
  if (e.key === 'Escape') emit('close')
}

watch(
  () => props.open,
  async (open) => {
    if (open) {
      previouslyFocused = document.activeElement as HTMLElement | null
      document.addEventListener('keydown', onKey)
      document.body.style.overflow = 'hidden'
      await nextTick()
      const first = panel.value?.querySelector<HTMLElement>('[autofocus], input, select, textarea, button')
      first?.focus({ preventScroll: true })
    } else {
      document.removeEventListener('keydown', onKey)
      document.body.style.overflow = ''
      previouslyFocused?.focus?.({ preventScroll: true })
    }
  },
  { immediate: true },
)

onBeforeUnmount(() => {
  document.removeEventListener('keydown', onKey)
  document.body.style.overflow = ''
})
</script>

<template>
  <Teleport to="body">
    <Transition name="fade">
      <div v-if="open" class="fixed inset-0 z-50 flex items-end justify-center sm:items-center sm:p-6">
        <div class="absolute inset-0 bg-black/60" @click="emit('close')" />
        <div
          ref="panel"
          role="dialog"
          aria-modal="true"
          :aria-label="title"
          class="relative flex max-h-[92dvh] w-full flex-col rounded-t-2xl border border-line bg-navy shadow-2xl sm:rounded-2xl"
          :class="width === 'lg' ? 'sm:max-w-2xl' : 'sm:max-w-lg'"
        >
          <header class="flex items-center justify-between border-b border-line px-5 py-4">
            <h2 class="text-base font-semibold">{{ title }}</h2>
            <button type="button" class="icon-btn -mr-2" aria-label="Close" @click="emit('close')">
              <AppIcon name="close" />
            </button>
          </header>
          <div class="overflow-y-auto px-5 py-5 pb-[max(1.25rem,env(safe-area-inset-bottom))]">
            <slot />
          </div>
        </div>
      </div>
    </Transition>
  </Teleport>
</template>
