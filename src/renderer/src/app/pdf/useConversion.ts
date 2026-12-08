import { computed, onBeforeUnmount, reactive, ref, shallowRef, watch } from 'vue'
import { remoteError } from '@shared/remoteError'
import { areaParts, cellBox } from '@shared/pdfConvert/cellRanges'
import { canEditPrint, DEFAULT_CONVERT_OPTIONS, familyOf, type Converted, type ConvertOptions, type SheetInfo } from '@shared/pdfConvert/constants'

/** How long the settings rest before the preview is made again (ms; Office takes seconds). */
const PREVIEW_MS = 600

/** A document waiting to become a PDF. */
export interface PendingDoc {
  name: string
  bytes: Uint8Array
}

/**
 * The conversion of one document: its print settings (a spreadsheet's), its sheets as the print sees them, the PDF
 * made with the current settings (made again shortly after each change; an older answer than the last asked for is
 * dropped). «Готово» only when the preview is of the settings shown.
 */
export function useConversion(doc: PendingDoc) {
  const family = familyOf(doc.name)
  const isSheet = family === 'sheet'
  const editable = canEditPrint(doc.name)
  const options = reactive<ConvertOptions>(structuredClone(DEFAULT_CONVERT_OPTIONS))
  const sheets = ref<SheetInfo[]>([])
  /** Typed areas that are not ranges (sheet → the error), kept out of the options. */
  const areaErrors = reactive<Record<string, string>>({})
  const preview = shallowRef<Converted>()
  const loading = ref(false)
  const error = ref('')
  /** The settings changed since the preview was made. */
  const stale = ref(true)
  const clipped = computed(() => sheets.value.filter((s) => s.clipped))
  const ready = computed(() => !!preview.value && !stale.value && !loading.value && !error.value)

  let seq = 0
  /** The PDF made with the settings as they are now. */
  async function convert(): Promise<void> {
    const my = ++seq
    loading.value = true
    error.value = ''
    try {
      // (a plain copy: a reactive object does not cross IPC)
      const r = await window.qa.pdfConvert(doc.name, doc.bytes, JSON.parse(JSON.stringify(options)) as ConvertOptions)
      if (my !== seq) return
      preview.value = r
      stale.value = false
    } catch (e) {
      if (my === seq) error.value = remoteError(e)
    } finally {
      if (my === seq) loading.value = false
    }
  }

  let timer: ReturnType<typeof setTimeout> | undefined
  watch(
    options,
    () => {
      stale.value = true
      clearTimeout(timer)
      timer = setTimeout(() => void convert(), PREVIEW_MS)
    },
    { deep: true },
  )
  onBeforeUnmount(() => {
    clearTimeout(timer)
    // (an answer coming after the dialog is gone is not wanted)
    seq++
  })

  /** A sheet's own print area typed: a valid one goes into the options, an empty one takes it away. */
  function setArea(sheet: string, value: string): void {
    const v = value.trim()
    delete areaErrors[sheet]
    try {
      areaParts(v).forEach(cellBox)
    } catch (e) {
      areaErrors[sheet] = e instanceof Error ? e.message : String(e)
      return
    }
    if (v) options.printAreas[sheet] = v
    else delete options.printAreas[sheet]
  }

  /** The sheets read (an editable book), the first preview made. */
  async function start(): Promise<void> {
    if (editable) sheets.value = await window.qa.pdfConvertInspect(doc.name, doc.bytes).catch(() => [])
    await convert()
  }
  void start()

  return { family, isSheet, editable, options, sheets, clipped, areaErrors, preview, loading, error, stale, ready, convert, setArea }
}
