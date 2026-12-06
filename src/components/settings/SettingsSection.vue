<script setup lang="ts">
defineProps<{ title: string; description?: string; id?: string }>()
</script>

<template>
  <section :id="id" class="card p-5 sm:p-6">
    <div class="mb-4 flex flex-wrap items-start justify-between gap-3">
      <div>
        <h2 class="text-base font-semibold">{{ title }}</h2>
        <p v-if="description" class="mt-0.5 max-w-xl text-sm text-muted">{{ description }}</p>
      </div>
      <slot name="action" />
    </div>
    <slot />
  </section>
</template>
