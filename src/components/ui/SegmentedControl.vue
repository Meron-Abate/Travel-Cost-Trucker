<script setup lang="ts" generic="T extends string">
defineProps<{ options: { value: T; label: string; disabled?: boolean }[]; label: string; size?: 'sm' | 'md' }>()
const model = defineModel<T>({ required: true })
</script>

<template>
  <div role="radiogroup" :aria-label="label" class="inline-flex rounded-xl border border-line bg-midnight p-1">
    <button
      v-for="opt in options"
      :key="opt.value"
      type="button"
      role="radio"
      :aria-checked="model === opt.value"
      :disabled="opt.disabled"
      class="rounded-lg px-3 font-medium transition-colors disabled:cursor-not-allowed disabled:opacity-40"
      :class="[
        size === 'sm' ? 'h-7 text-xs' : 'h-9 text-sm',
        model === opt.value ? 'bg-navy-2 text-cloud shadow-sm ring-1 ring-line' : 'text-muted hover:text-cloud',
      ]"
      @click="model = opt.value"
    >
      {{ opt.label }}
    </button>
  </div>
</template>
