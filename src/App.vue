<script setup lang="ts">
import { useRoute } from 'vue-router'
import AppSidebar from '@/components/layout/AppSidebar.vue'
import BottomNav from '@/components/layout/BottomNav.vue'
import TopBar from '@/components/layout/TopBar.vue'
import ExpenseSheet from '@/components/expenses/ExpenseSheet.vue'
import TripEditSheet from '@/components/trips/TripEditSheet.vue'
import PlanSheet from '@/components/plans/PlanSheet.vue'
import ConfirmDialog from '@/components/ui/ConfirmDialog.vue'
import ToastHost from '@/components/ui/ToastHost.vue'
import TourOverlay from '@/components/ui/TourOverlay.vue'

const route = useRoute()
</script>

<template>
  <RouterView v-if="route.meta.bare" />
  <div v-else class="min-h-dvh md:pl-64">
    <AppSidebar class="hidden md:flex" />
    <div class="flex min-h-dvh flex-col pb-[calc(4rem+env(safe-area-inset-bottom))] md:pb-0">
      <TopBar />
      <main class="mx-auto w-full max-w-6xl flex-1 px-4 py-5 md:px-8 md:py-8">
        <RouterView />
      </main>
    </div>
    <BottomNav class="md:hidden" />
    <ExpenseSheet />
    <TripEditSheet />
    <PlanSheet />
    <TourOverlay />
  </div>
  <ConfirmDialog />
  <ToastHost />
</template>
