<script setup lang="ts">
import { computed, ref, shallowRef } from 'vue'
import { ACCEPT_DOCS, familyOf, pdfNameOf } from '@shared/pdfConvert/constants'
import ConvertDialog from './ConvertDialog.vue'
import type { PendingDoc } from './useConversion'
import Icon from '../../../components/Icon.vue'
import ZoomChip from '../../../components/ZoomChip.vue'
import SignaturePad from '../../../components/SignaturePad.vue'
import { useTints } from './imageData'
import { usePageGeometry } from './pageGeometry'
import PlacedSignature from './PlacedSignature.vue'
import { signedPdf } from './savePdf'
import SignatureBar from './SignatureBar.vue'
import SignatureShelf from './SignatureShelf.vue'
import { usePdfDocument } from './usePdfDocument'
import { usePlacements } from './usePlacements'
import { useSignatures } from './useSignatures'

/**
 * Подпись PDF: open a document — a PDF as it is, any other (Word, Excel, PowerPoint, text, a picture) through the
 * conversion with its print settings — make a signature (drawn, typed in a handwriting font or from a picture) once —
 * it is kept — and put it anywhere on any page, as many times as needed (drag it from the panel or click it). A placed
 * one moves (across pages too), resizes, turns, takes a colour and transparency; then the signed copy is saved. The
 * document is closed by «×» (the workspace empty again). Nothing leaves the computer. The parts live in ./pdf.
 */
const signatures = useSignatures()
const pdf = usePdfDocument(() => placements.reset())
const { fileName, sourceName, pages, zoom, busy, setCanvas, setZoom } = pdf
const scrollEl = ref<HTMLElement>()
const fileIn = ref<HTMLInputElement>()
const tints = useTints()
const placements = usePlacements({
  pages,
  zoom,
  geometry: usePageGeometry(scrollEl),
  makeTint: (url, c) => void tints.tinted(url, c),
  openDoc: (f) => void openDoc(f),
  keysBusy: () => signatures.padOpen.value || !!converting.value,
})
const { items, selected, sel, pageItems, onDrop } = placements
const { padOpen } = signatures
const hasDoc = computed(() => !!pages.value.length)
const deselect = () => void (selected.value = undefined)
const closePad = () => void (padOpen.value = false)

/** The drawings as last saved (or as opened): others on the pages — unsaved work (every change makes a new list). */
const savedItems = shallowRef(items.value)
const unsaved = computed(() => items.value.length > 0 && items.value !== savedItems.value)
/** The unsaved drawings may go (asked first). */
const mayDrop = () => !unsaved.value || confirm('Поставленные подписи не сохранены и пропадут. Продолжить?')

/** A document waiting in the conversion dialog. */
const converting = shallowRef<PendingDoc>()

/** A file chosen or dropped: a PDF — opened; another document — into the conversion; else — said it is not taken. */
async function openDoc(f: File | undefined): Promise<void> {
  if (fileIn.value) fileIn.value.value = '' // (the same file can be taken again)
  if (!f) return
  const family = familyOf(f.name)
  if (!family) return void alert(`Формат «${f.name}» не поддерживается. Можно открыть PDF, документы Word, Excel, PowerPoint, текст и изображения.`)
  if (!mayDrop()) return
  const bytes = new Uint8Array(await f.arrayBuffer())
  if (family === 'pdf') return void (await opened(f.name, bytes))
  converting.value = { name: f.name, bytes }
}
/** A PDF in the workspace (a converted one — under its document's name). */
async function opened(name: string, bytes: Uint8Array, source = ''): Promise<void> {
  await pdf.openBytes(name, bytes, source)
  savedItems.value = items.value
}
function onConverted(bytes: Uint8Array): void {
  const doc = converting.value
  converting.value = undefined
  if (doc) void opened(pdfNameOf(doc.name), bytes, doc.name)
}

/** The document closed: the workspace is empty again (the signatures on the panel stay). */
function closeDoc(): void {
  if (!mayDrop()) return
  pdf.close()
  placements.reset()
  savedItems.value = items.value
}

/** The copy saved where the user picks: signed — «… (подписан).pdf»; a converted one without drawings — as it is. */
async function save(): Promise<void> {
  const original = pdf.original()
  if (!original) return
  busy.value = 'Сохраняю…'
  try {
    const list = items.value
    const bytes = list.length ? await signedPdf(original, list, pages.value, (it) => (it.tint ? tints.tinted(it.url, it.tint) : Promise.resolve(it.url))) : original
    const base = fileName.value.replace(/\.pdf$/i, '')
    const where = await window.qa.pdfSave(bytes, list.length ? `${base} (подписан).pdf` : `${base}.pdf`)
    if (where) {
      busy.value = 'Сохранено'
      savedItems.value = list
    }
    setTimeout(() => (busy.value = ''), 1600)
  } catch (e) {
    busy.value = ''
    alert(`Не удалось сохранить: ${e instanceof Error ? e.message : String(e)}`)
  }
}
</script>

<template>
  <div class="ps tw:flex tw:h-full tw:min-h-0">
    <SignatureShelf :signatures="signatures" :placements="placements" :has-doc="hasDoc" />

    <section class="main tw:flex-1 tw:min-w-0 tw:flex tw:flex-col">
      <div class="bar tw:flex-none tw:flex tw:items-center tw:gap-8 tw:h-44 tw:py-0 tw:px-12 tw:border-b tw:border-b-border tw:whitespace-nowrap">
        <button class="btn tw:inline-flex tw:items-center tw:gap-6 tw:h-28 tw:py-0 tw:px-11 tw:border tw:border-border tw:rounded-[4px] tw:bg-transparent tw:text-text-2 tw:text-[12px] tw:hover:enabled:bg-wash/6 tw:disabled:opacity-45 tw:[.zoom_&]:inline-flex tw:[.zoom_&]:py-4 tw:[.zoom_&]:px-6 tw:[.zoom_&]:border-0 tw:[.zoom_&]:bg-transparent tw:[.zoom_&]:text-muted tw:[.zoom_&]:hover:text-text tw:hover:enabled:not-[.zoom_&]:border-border-3" title="PDF, Word, Excel, PowerPoint, текст или изображение — не PDF сначала конвертируется" @click="fileIn?.click()"><Icon name="upload" :size="13" />Открыть документ</button>
        <input ref="fileIn" type="file" :accept="ACCEPT_DOCS" hidden @change="openDoc(($event.target as HTMLInputElement).files?.[0])" />
        <span class="fn tw:min-w-0 tw:overflow-hidden tw:text-ellipsis tw:text-text-2 tw:text-[12.5px] tw:[.zoom_&]:min-w-40 tw:[.zoom_&]:text-center tw:[.zoom_&]:tabular-nums tw:[.zoom_&]:font-data" :title="sourceName ? `${sourceName} → ${fileName}` : fileName">{{ fileName }}<span v-if="sourceName" class="tw:text-muted"> · из {{ sourceName }}</span></span>
        <button v-if="hasDoc" class="tw:flex-none tw:inline-flex tw:items-center tw:justify-center tw:w-24 tw:h-24 tw:p-0 tw:border-0 tw:rounded-r2 tw:bg-transparent tw:text-muted tw:hover:bg-wash/7 tw:hover:text-text" title="Закрыть документ — рабочее пространство очистится (подписи на панели останутся)" @click="closeDoc"><Icon name="x" :size="13" /></button>
        <span class="sp tw:flex-1 tw:[.zoom_&]:min-w-40 tw:[.zoom_&]:text-center tw:[.zoom_&]:tabular-nums tw:[.zoom_&]:font-data"></span>
        <span v-if="busy" class="busy tw:text-accent-fg tw:text-[12px] tw:[.zoom_&]:min-w-40 tw:[.zoom_&]:text-center tw:[.zoom_&]:tabular-nums tw:[.zoom_&]:font-data">{{ busy }}</span>
        <template v-if="hasDoc">
          <ZoomChip class="tw:[.zoom_&]:inline-flex tw:[.zoom_&]:py-4 tw:[.zoom_&]:px-6 tw:[.zoom_&]:not-hover:border-0 tw:[.zoom_&]:bg-transparent tw:[.zoom_&]:not-hover:text-muted tw:[.zoom_&]:hover:text-text" :model-value="zoom * 100" :min="25" :max="400" @update:model-value="(v) => setZoom(v / 100)" />
          <button class="btn pri tw:inline-flex tw:items-center tw:gap-6 tw:h-28 tw:py-0 tw:px-11 tw:border tw:border-border tw:rounded-[4px] tw:text-[12px] tw:hover:enabled:bg-accent-hi tw:[&&&]:border-transparent tw:bg-accent tw:text-on-accent tw:disabled:opacity-45 tw:[.zoom_&]:inline-flex tw:[.zoom_&]:py-4 tw:[.zoom_&]:px-6 tw:[.zoom_&]:border-0 tw:[.zoom_&]:hover:text-text" :disabled="!items.length && !sourceName" :title="items.length ? 'Сохранить подписанную копию' : sourceName ? 'Сохранить сконвертированный PDF (без подписей)' : 'Поставьте подпись, чтобы сохранить копию'" @click="save"><Icon name="download" :size="13" />Сохранить PDF</button>
        </template>
      </div>
      <div ref="scrollEl" class="pages tw:flex-1 tw:min-h-0 tw:overflow-auto tw:flex tw:flex-col tw:items-center tw:gap-16 tw:pt-58 tw:pr-18 tw:pb-18 tw:pl-18 tw:bg-bg" @pointerdown.self="deselect" @dragover.prevent @drop.prevent="onDrop">
        <div v-if="!hasDoc" class="empty tw:m-auto tw:flex tw:flex-col tw:items-center tw:gap-12 tw:text-muted tw:text-[13px]">
          <Icon name="signature" :size="34" />
          <p class="tw:m-0">Откройте или перетащите сюда документ, создайте подпись слева и поставьте её на страницу</p>
          <p class="tw:m-0 tw:text-[12px]">PDF откроется сразу; Word, Excel, PowerPoint, текст и изображения — сначала конвертируются (для таблиц — с настройкой области печати)</p>
          <button class="btn pri tw:inline-flex tw:items-center tw:gap-6 tw:h-28 tw:py-0 tw:px-11 tw:border tw:border-border tw:rounded-[4px] tw:text-[12px] tw:hover:enabled:bg-accent-hi tw:[&&&]:border-transparent tw:bg-accent tw:text-on-accent tw:disabled:opacity-45 tw:[.zoom_&]:inline-flex tw:[.zoom_&]:py-4 tw:[.zoom_&]:px-6 tw:[.zoom_&]:border-0 tw:[.zoom_&]:hover:text-text" @click="fileIn?.click()"><Icon name="upload" :size="13" />Открыть документ</button>
        </div>
        <div
          v-for="(p, i) in pages"
          :key="i"
          class="pg tw:relative tw:flex-none tw:bg-page tw:[box-shadow:0_6px_24px_rgb(var(--shadow-rgb)/calc(0.5*var(--shadow-k)))]"
          :data-page="i + 1"
          :style="{ width: `${p.w * zoom}px`, height: `${p.h * zoom}px` }"
          @pointerdown.self="deselect"
        >
          <canvas class="tw:block" :ref="setCanvas(i + 1)" :style="{ width: `${p.w * zoom}px`, height: `${p.h * zoom}px` }" @pointerdown="deselect"></canvas>
          <PlacedSignature v-for="it in pageItems(i + 1)" :key="it.id" :it="it" :selected="selected === it.id" :zoom="zoom" :src="tints.shown(it)" :placements="placements" />
          <!-- the selected drawing's toolbar: colour, transparency, copy, remove -->
          <SignatureBar v-if="sel && sel.page === i + 1" :sel="sel" :zoom="zoom" :placements="placements" />
          <span class="pn tw:[.zoom_&]:min-w-40 tw:[.zoom_&]:text-center tw:[.zoom_&]:tabular-nums tw:[.zoom_&]:font-data tw:absolute tw:right-8 tw:-bottom-18 tw:text-dim tw:text-[11px]">{{ i + 1 }} / {{ pages.length }}</span>
        </div>
      </div>
    </section>
    <SignaturePad v-if="padOpen" @save="signatures.save" @close="closePad" />
    <ConvertDialog v-if="converting" :key="converting.name" :doc="converting" @done="onConverted" @close="converting = undefined" />
  </div>
</template>

<style scoped src="./PdfSignView.css"></style>
