<script setup lang="ts">
import { ref } from 'vue'
import { appInfoRows, appInfoText, type AppInfoRow } from '@shared/appInfo'
import Icon from '../../components/Icon.vue'
import { useFlash } from '../../lib/useFlash'
import { useEscLayer } from '../../lib/usePopover'

/** «Свойства»: the versions the app is built of (Chromium, Electron…), the system, its files — copied as a text. */
const emit = defineEmits<{ close: [] }>()
const rows = ref<AppInfoRow[]>([])
const failed = ref('')
window.qa.appInfo().then(
  (i) => (rows.value = appInfoRows(i)),
  (e) => (failed.value = e instanceof Error ? e.message : String(e)),
)
const { shown: copied, flash } = useFlash(1400)
async function copy(): Promise<void> {
  await window.qa.copyText(appInfoText(rows.value))
  flash(true)
}
useEscLayer(ref(true), () => emit('close'))
</script>

<template>
  <Teleport to="body">
    <div class="tw:fixed tw:inset-0 tw:z-1800 tw:grid tw:place-items-center tw:bg-scrim-soft" @mousedown.self="emit('close')">
      <div class="tw:flex tw:flex-col tw:w-[min(560px,calc(100vw-32px))] tw:max-h-[calc(100vh-48px)] tw:border tw:border-border-2 tw:rounded-r3 tw:bg-panel tw:shadow-pop tw:overflow-hidden" role="dialog" aria-label="Свойства">
        <header class="tw:flex-none tw:flex tw:items-center tw:gap-4 tw:py-10 tw:pr-12 tw:pl-20 tw:border-b tw:border-b-border">
          <h2 class="tw:flex-1 tw:min-w-0 tw:m-0 tw:text-[15px] tw:truncate">Свойства</h2>
          <button class="tw:grid tw:place-items-center tw:w-28 tw:h-28 tw:p-0 tw:border-0 tw:rounded-[5px] tw:bg-transparent tw:text-text-2 tw:hover:enabled:bg-hover" :class="{ 'tw:text-up-fg': copied }" :disabled="!rows.length" :title="copied ? 'Скопировано' : 'Копировать всё'" @click="copy"><Icon :name="copied ? 'check' : 'copy'" :size="14" /></button>
          <button class="tw:grid tw:place-items-center tw:w-28 tw:h-28 tw:p-0 tw:border-0 tw:rounded-[5px] tw:bg-transparent tw:text-text-2 tw:hover:enabled:bg-hover" title="Закрыть (Esc)" @click="emit('close')"><Icon name="x" :size="14" /></button>
        </header>
        <p v-if="failed" class="tw:m-0 tw:py-14 tw:px-20 tw:text-down-fg tw:text-[12.5px]">{{ failed }}</p>
        <dl class="tw:m-0 tw:py-14 tw:px-20 tw:grid tw:grid-cols-[150px_minmax(0,1fr)] tw:gap-x-14 tw:gap-y-8 tw:overflow-y-auto tw:text-[12.5px]">
          <template v-for="r in rows" :key="r.label">
            <dt class="tw:text-muted">{{ r.label }}</dt>
            <dd class="tw:m-0 tw:text-text tw:font-data tw:text-[12px] tw:wrap-anywhere tw:select-text">{{ r.value }}</dd>
          </template>
        </dl>
      </div>
    </div>
  </Teleport>
</template>
