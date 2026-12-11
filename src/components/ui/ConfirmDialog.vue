<script setup lang="ts">
import { computed } from 'vue'
import { useUiStore } from '@/stores/ui'
import AppModal from './AppModal.vue'

const ui = useUiStore()
const req = computed(() => ui.confirmRequest)
</script>

<template>
  <AppModal :open="!!req" :title="req?.title ?? ''" @close="ui.settleConfirm(false)">
    <p class="text-sm leading-relaxed text-muted">{{ req?.message }}</p>
    <div class="mt-6 flex justify-end gap-2">
      <button type="button" class="btn btn-secondary" @click="ui.settleConfirm(false)">{{ req?.cancelLabel ?? 'Cancel' }}</button>
      <button
        type="button"
        class="btn"
        :class="req?.danger ? 'bg-danger text-white hover:bg-danger/90' : 'btn-primary'"
        @click="ui.settleConfirm(true)"
      >
        {{ req?.confirmLabel }}
      </button>
    </div>
  </AppModal>
</template>
