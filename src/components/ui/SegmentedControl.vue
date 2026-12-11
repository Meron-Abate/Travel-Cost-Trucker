<script setup lang="ts" generic="T extends string">
defineProps<{
  options: { value: T; label: string; disabled?: boolean }[]
  label: string
  size?: 'sm' | 'md'
  /** Stretch to the full width with equal segments (useful on phones). */
  block?: boolean
}>()
const model = defineModel<T>({ required: true })
</script>

<template>
  <div
    role="radiogroup"
    :aria-label="label"
    class="max-w-full rounded-xl border border-line bg-midnight p-1"
    :class="block ? 'flex w-full' : 'inline-flex'"
  >
    <button
      v-for="opt in options"
      :key="opt.value"
      type="button"
      role="radio"
      :aria-checked="model === opt.value"
      :disabled="opt.disabled"
      class="rounded-lg font-medium whitespace-nowrap transition-colors disabled:cursor-not-allowed disabled:opacity-40"
      :class="[
        size === 'sm' ? 'h-7 px-3 text-xs' : 'h-9 px-3 text-sm',
        block ? 'min-w-0 flex-1 px-1.5 text-xs min-[380px]:px-3 min-[380px]:text-sm' : '',
        model === opt.value ? 'bg-navy-2 text-cloud shadow-sm ring-1 ring-line' : 'text-muted hover:text-cloud',
      ]"
      @click="model = opt.value"
    >
      {{ opt.label }}
    </button>
  </div>
</template>
