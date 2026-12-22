<script setup lang="ts">
/**
 * A PDF shown as it will be signed: its pages one under another at the width given (the first ones — a long document
 * shows how many more there are). Drawn again when the PDF changes; a newer drawing stops an older one.
 */
import { markRaw, nextTick, onBeforeUnmount, ref, shallowRef, watch } from 'vue'
import { pdfjs, type PdfDoc } from './pdfjs'

const props = defineProps<{ pdf: Uint8Array; width: number }>()
const emit = defineEmits<{ pages: [n: number] }>()
/** How many pages are drawn at most. */
const MAX_PAGES = 30

const doc = shallowRef<PdfDoc>()
const sizes = ref<Array<{ w: number; h: number }>>([])
const canvases = new Map<number, HTMLCanvasElement>()
const setCanvas = (i: number) => (el: unknown) => (el instanceof HTMLCanvasElement ? canvases.set(i, el) : canvases.delete(i))
const failed = ref('')

let seq = 0
async function show(pdf: Uint8Array): Promise<void> {
  const my = ++seq
  failed.value = ''
  try {
    const d = await pdfjs.getDocument({ data: pdf.slice() }).promise
    if (my !== seq) return void d.destroy()
    void doc.value?.destroy()
    doc.value = markRaw(d)
    emit('pages', d.numPages)
    const list: Array<{ w: number; h: number }> = []
    for (let i = 1; i <= Math.min(d.numPages, MAX_PAGES); i++) {
      const vp = (await d.getPage(i)).getViewport({ scale: 1 })
      list.push({ w: vp.width, h: vp.height })
    }
    if (my !== seq) return
    sizes.value = list
    await nextTick()
    const dpr = window.devicePixelRatio || 1
    for (let i = 1; i <= list.length; i++) {
      if (my !== seq) return
      const c = canvases.get(i)
      if (!c) continue
      const p = await d.getPage(i)
      const vp = p.getViewport({ scale: (props.width / list[i - 1].w) * dpr })
      c.width = Math.floor(vp.width)
      c.height = Math.floor(vp.height)
      await p.render({ canvasContext: c.getContext('2d')!, viewport: vp }).promise
    }
  } catch (e) {
    if (my === seq) failed.value = e instanceof Error ? e.message : String(e)
  }
}
watch(() => props.pdf, (p) => void show(p), { immediate: true })
onBeforeUnmount(() => {
  seq++
  void doc.value?.destroy()
})
</script>

<template>
  <div class="tw:flex tw:flex-col tw:items-center tw:gap-10">
    <p v-if="failed" class="tw:m-0 tw:text-down-fg tw:text-[12px]">Предпросмотр не открылся: {{ failed }}</p>
    <canvas v-for="(s, i) in sizes" :key="i" :ref="setCanvas(i + 1)" class="tw:block tw:flex-none tw:bg-text-hi tw:[box-shadow:var(--shadow-menu)]" :style="{ width: `${width}px`, height: `${(s.h / s.w) * width}px` }"></canvas>
    <p v-if="doc && doc.numPages > sizes.length && sizes.length" class="tw:m-0 tw:text-muted tw:text-[12px]">… и ещё {{ doc.numPages - sizes.length }} стр.</p>
  </div>
</template>
