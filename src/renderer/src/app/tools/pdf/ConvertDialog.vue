<script setup lang="ts">
/**
 * «Конвертация в PDF»: a document that is not a PDF, shown as the PDF it will become (made by Office, LibreOffice or
 * the app itself), with a spreadsheet's print settings beside; «Открыть для подписи» takes the PDF of the settings
 * shown into the signing. Esc / «Отмена» — nothing opened.
 */
import { onBeforeUnmount, onMounted, ref } from 'vue'
import { isOfficeFamily } from '@shared/pdfConvert/constants'
import Icon from '../../../components/Icon.vue'
import PdfPreview from './PdfPreview.vue'
import SheetPrintSettings from './SheetPrintSettings.vue'
import { useConversion, type PendingDoc } from './useConversion'

const props = defineProps<{ doc: PendingDoc }>()
const emit = defineEmits<{ done: [pdf: Uint8Array]; close: [] }>()
const c = useConversion(props.doc)
const { preview, loading, error, stale, ready, convert } = c
const pageCount = ref(0)
/** The preview's page width (px). */
const PAGE_W = 520

function approve(): void {
  if (ready.value && preview.value) emit('done', preview.value.pdf)
}
function onKey(e: KeyboardEvent): void {
  if (e.key !== 'Escape') return
  e.stopPropagation()
  emit('close')
}
onMounted(() => window.addEventListener('keydown', onKey, true))
onBeforeUnmount(() => window.removeEventListener('keydown', onKey, true))
</script>

<template>
  <Teleport to="body">
    <div class="tw:fixed tw:inset-0 tw:z-1500 tw:flex tw:items-center tw:justify-center tw:bg-(--tool-scrim)" @pointerdown.self="emit('close')">
      <div class="tw:flex tw:flex-col tw:w-[min(1040px,94vw)] tw:h-[88vh] tw:rounded-r3 tw:border tw:border-wash/10 tw:bg-panel tw:[box-shadow:var(--shadow-menu)] tw:text-text">
        <div class="tw:flex-none tw:flex tw:items-center tw:gap-10 tw:h-44 tw:px-14 tw:border-b tw:border-b-border tw:whitespace-nowrap tw:text-[13px]">
          <Icon name="file" :size="14" class="tw:flex-none tw:text-muted" />
          <b class="tw:flex-none">Конвертация в PDF</b>
          <span class="tw:min-w-0 tw:truncate tw:text-text-2" :title="doc.name">{{ doc.name }}</span>
          <span class="tw:flex-1"></span>
          <span v-if="preview && !loading" class="tw:min-w-0 tw:truncate tw:text-muted tw:text-[12px]">{{ preview.engine }} · {{ pageCount }} стр.</span>
          <button class="tw:flex-none tw:inline-flex tw:items-center tw:justify-center tw:w-28 tw:h-28 tw:p-0 tw:border-0 tw:rounded-r2 tw:bg-transparent tw:text-muted tw:hover:bg-wash/7 tw:hover:text-text" title="Закрыть (Esc)" @click="emit('close')"><Icon name="x" :size="14" /></button>
        </div>

        <div class="tw:flex-1 tw:min-h-0 tw:flex">
          <aside v-if="c.isSheet" class="tw:flex-none tw:w-380 tw:p-14 tw:border-r tw:border-r-border tw:overflow-y-auto">
            <SheetPrintSettings :c="c" />
          </aside>
          <section class="tw:relative tw:flex-1 tw:min-w-0 tw:overflow-auto tw:p-16 tw:bg-bg">
            <PdfPreview v-if="preview" :pdf="preview.pdf" :width="PAGE_W" :class="{ 'tw:opacity-45': loading || stale }" @pages="(n) => (pageCount = n)" />
            <div v-if="loading || error || !preview" class="tw:absolute tw:inset-x-0 tw:top-16 tw:flex tw:justify-center tw:pointer-events-none">
              <div class="tw:flex tw:items-center tw:gap-8 tw:max-w-[80%] tw:py-8 tw:px-12 tw:rounded-r2 tw:border tw:border-border-2 tw:bg-panel tw:text-[12.5px] tw:pointer-events-auto" :class="error && !loading ? 'tw:text-down-fg' : 'tw:text-text-2'">
                <template v-if="loading"><Icon name="refresh" :size="13" class="tw:animate-spin" />Готовлю PDF{{ isOfficeFamily(c.family) ? ' — Office может думать несколько секунд' : '' }}…</template>
                <template v-else-if="error"><Icon name="alertTriangle" :size="13" class="tw:flex-none" /><span class="tw:min-w-0">{{ error }}</span><button class="tw:flex-none tw:h-24 tw:px-8" @click="convert">Повторить</button></template>
              </div>
            </div>
          </section>
        </div>

        <div class="tw:flex-none tw:flex tw:items-center tw:gap-8 tw:h-48 tw:px-14 tw:border-t tw:border-t-border tw:whitespace-nowrap">
          <span class="tw:min-w-0 tw:truncate tw:text-muted tw:text-[12px]">После конвертации документ откроется для подписи; исходный файл не меняется.</span>
          <span class="tw:flex-1"></span>
          <button class="tw:inline-flex tw:items-center tw:gap-6 tw:h-28 tw:px-12 tw:text-[12px]" @click="emit('close')">Отмена</button>
          <button class="tw:inline-flex tw:items-center tw:gap-6 tw:h-28 tw:px-12 tw:border-transparent tw:bg-accent tw:text-on-accent tw:text-[12px] tw:disabled:opacity-45" :disabled="!ready" :title="ready ? '' : 'Дождитесь предпросмотра с текущими настройками'" @click="approve"><Icon name="signature" :size="13" />Открыть для подписи</button>
        </div>
      </div>
    </div>
  </Teleport>
</template>
