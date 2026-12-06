<script setup lang="ts">
import { computed } from 'vue'
import { usePlansStore } from '@/stores/plans'
import { useUiStore } from '@/stores/ui'
import { planProgress } from '@/services/plans'
import AppIcon from '@/components/ui/AppIcon.vue'
import PlanRow from '@/components/plans/PlanRow.vue'

/** Top open priorities, checkable right from the dashboard. */
const plans = usePlansStore()
const ui = useUiStore()
const progress = computed(() => planProgress(plans.current))
const next = computed(() => plans.current.filter((p) => !p.done).slice(0, 4))
</script>

<template>
  <section class="card p-3 sm:p-4">
    <div class="flex items-center justify-between px-2 pb-2">
      <div>
        <h2 class="text-sm font-semibold">Plans</h2>
        <p v-if="progress.total" class="num text-xs text-muted">{{ progress.done }} of {{ progress.total }} checked off</p>
      </div>
      <div class="flex items-center gap-1">
        <button type="button" class="icon-btn" aria-label="Add a plan" @click="ui.openPlanEditor(null)"><AppIcon name="plus" :size="16" /></button>
        <RouterLink to="/plans" class="flex items-center gap-1 text-xs font-medium text-electric hover:text-cloud">
          All <AppIcon name="chevronRight" :size="14" />
        </RouterLink>
      </div>
    </div>
    <div v-if="progress.total" class="mx-2 mb-2 h-1.5 overflow-hidden rounded-full bg-midnight">
      <div class="h-full rounded-full bg-gradient-to-r from-electric to-lime" :style="{ width: `${progress.ratio * 100}%` }" />
    </div>
    <PlanRow v-for="p in next" :key="p.id" :plan="p" compact />
    <p v-if="progress.total && !next.length" class="px-2 py-4 text-center text-sm text-lime">Everything checked off.</p>
    <div v-if="!progress.total" class="px-2 py-4 text-center">
      <p class="text-sm text-muted">Keep a list of what to buy and where to go.</p>
      <RouterLink to="/plans" class="btn btn-secondary btn-sm mt-3"><AppIcon name="checklist" :size="15" /> Start a list</RouterLink>
    </div>
  </section>
</template>
