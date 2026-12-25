<script setup lang="ts">
/**
 * A tab of the safe: the PIN pad while the document is locked; opened — the note's editor (with the components kept
 * in the safe) inside an amber frame with a band that says it is encrypted (never taken for an ordinary note). Any
 * work here puts off its locking by itself.
 */
import { computed, ref } from 'vue'
import { areaAtTopEdge, bottomCornersOf } from '@shared/panelSides'
import { remoteError } from '@shared/remoteError'
import { safeIdOf } from '@shared/safe/safePath'
import Icon from '@renderer/components/Icon.vue'
import MdEditor from '@renderer/components/MdEditor.vue'
import { appZoom } from '@renderer/lib/appZoom'
import NoteToolbar from '@nb/editor/toolbar/NoteToolbar.vue'
import { isWide, layout, toggleWide, wideHint, wideStyle } from '@nb/workspace/paneLayout'
import { lockSafe, openSafeDoc, safeIdleMin, setSafeText, touchSafe, unlockSafe } from '@nb/workspace/safeDocs'
import { safeDocOf, safeTitleOf } from '@nb/workspace/safeTitles'
import { BASE_PX, setZoom } from '../nodeInfo'
import { NoteEditors } from '../noteEditors'
import { useNotebookScreen } from '../notebookScreen'
import PinPad from './PinPad.vue'
import SafePinDialog from './SafePinDialog.vue'
import { SAFE_PIN_TITLE } from './pinTitles'

const props = defineProps<{ path: string; pi: number }>()
const { editors, images, toast } = useNotebookScreen()
const id = computed(() => safeIdOf(props.path) ?? '')
const doc = computed(() => openSafeDoc(id.value))
const listed = computed(() => safeDocOf(id.value))
const pinOpen = ref(false)
const pad = ref<InstanceType<typeof PinPad>>()
const work = () => touchSafe(id.value)
async function check(pin: string): Promise<void> {
  try {
    await unlockSafe(id.value, pin)
  } catch (e) {
    throw new Error(remoteError(e))
  }
}

// ---------- the editor ----------
/** Kept for the pane's own document (the pane may be renumbered while it is shown). */
const pane = layout.panes[props.pi]
const editorKey = NoteEditors.key(pane, props.path)
const setEditor = (el: unknown) => editors.set(editorKey, el)
/** A click on the empty places (the margins, under the text): the cursor goes into the text. */
const EMPTY_PLACES = ['pscroll', 'mde', 'cm-editor', 'cm-scroller']
function onDown(e: MouseEvent): void {
  if (e.button !== 0 || !EMPTY_PLACES.some((c) => (e.target as HTMLElement).classList.contains(c))) return
  e.preventDefault()
  editors.get(editorKey)?.focusAt(e.clientX, e.clientY)
}
function onWheel(e: WheelEvent): void {
  work()
  if (!(e.ctrlKey || e.metaKey) || !e.deltaY) return
  e.preventDefault()
  setZoom((layout.zoom || 100) + (e.deltaY < 0 ? 10 : -10))
}

// ---------- the frame ----------
/** The frame's bottom corners follow the window block's where it reaches them (inside its border; the scale taken off). */
const corners = computed(() => {
  const at = bottomCornersOf(props.pi, layout.panes.length, layout.splitAt, layout.sideHidden ? undefined : layout.sideAt)
  const r = `calc((var(--r-frame) - 1px) / ${appZoom.value / 100})`
  return { borderBottomLeftRadius: at.left ? r : '0', borderBottomRightRadius: at.right ? r : '0' }
})
/** The text's width is switched in the tab row of the corner pane; the other pane's document has its own button. */
const ownWidth = computed(() => props.pi !== areaAtTopEdge('right', layout.panes.length, layout.splitAt))
const FRAME = 'tw:flex-1 tw:min-h-0 tw:flex tw:flex-col tw:border-2 tw:border-warn tw:overflow-hidden'
const BTN = 'tw:flex-none tw:inline-flex tw:items-center tw:gap-5 tw:h-24 tw:px-8 tw:text-[12px]'
</script>

<template>
  <!-- (a press anywhere in it: the keyboard goes to the pad) -->
  <div v-if="!doc" :class="FRAME" :style="corners" @mousedown.prevent="pad?.focus()">
    <div class="tw:flex-1 tw:min-h-0 tw:flex tw:flex-col tw:items-center tw:justify-center tw:gap-16 tw:overflow-y-auto">
      <Icon name="lock" :size="34" class="tw:text-warn" />
      <b class="tw:max-w-[80%] tw:truncate tw:text-text-hi tw:text-[15px]">{{ safeTitleOf(id) }}</b>
      <p v-if="listed?.noKey" class="tw:m-0 tw:max-w-420 tw:text-center tw:text-text-2 tw:text-[12.5px]">Документ зашифрован на другом компьютере. Загрузите файл-ключ: Настройки → Сейф.</p>
      <PinPad v-else :key="id" ref="pad" :hint="SAFE_PIN_TITLE[listed?.pin ?? 'own']" :check="check" />
    </div>
  </div>
  <div v-else :class="FRAME" :style="{ ...corners, ...wideStyle(path) }" @pointermove="work" @pointerdown="work" @keydown.capture="work" @scroll.capture="work" @wheel="onWheel">
    <header class="tw:flex-none tw:flex tw:items-center tw:gap-8 tw:h-34 tw:px-12 tw:bg-warn/16 tw:text-[12.5px] tw:whitespace-nowrap">
      <Icon name="lock" :size="13" class="tw:flex-none tw:text-warn" />
      <b class="tw:min-w-0 tw:truncate tw:text-text-hi">{{ safeTitleOf(id) }}</b>
      <span class="tw:flex-none tw:text-warn">Зашифрован</span>
      <span v-if="doc.error" class="tw:min-w-0 tw:truncate tw:text-down-fg" :title="doc.error">{{ doc.error }}</span>
      <span v-else class="tw:min-w-0 tw:shrink-[9999] tw:truncate tw:text-muted">{{ doc.text === doc.saved ? `заблокируется через ${safeIdleMin} мин без действий` : 'сохраняется…' }}</span>
      <span class="tw:flex-1"></span>
      <button v-if="ownWidth" :class="[BTN, { 'tw:text-accent-fg': isWide(path) }]" :title="wideHint(path)" @click="toggleWide(path)"><Icon name="expand" :size="13" class="tw:rotate-90" /></button>
      <button :class="BTN" :title="`${SAFE_PIN_TITLE[listed?.pin ?? 'own']} — сменить`" @click="pinOpen = true"><Icon name="keyboard" :size="13" /></button>
      <button class="primary" :class="BTN" title="Сохранить и закрыть на ПИН" @click="lockSafe(id)"><Icon name="lock" :size="11" />Заблокировать</button>
    </header>
    <div class="pscroll tw:flex-1 tw:min-h-0 tw:overflow-y-auto tw:flex tw:flex-col" :style="{ fontSize: `${(BASE_PX * (layout.zoom || 100)) / 100}px` }" @mousedown="onDown">
      <NoteToolbar safe @act="(a) => editors.get(editorKey)?.runTool(a)" />
      <MdEditor
        :key="path"
        :ref="setEditor"
        class="tw:mt-18"
        safe
        :text="doc.text"
        :path="path"
        :readonly="doc.closing"
        @change="(t) => (setSafeText(id, t), work())"
        @warn="toast.say"
        @pick-image="images.pickImages(pane)"
      />
    </div>
    <SafePinDialog v-if="pinOpen" what="doc" :id="id" @close="pinOpen = false" />
  </div>
</template>
