<script setup lang="ts">
import { computed, onBeforeUnmount, onMounted, ref, watch } from 'vue'
import { isBoard } from '@shared/whiteboard'
import EventModal from '../../components/EventModal.vue'
import EventCard from '../../components/EventCard.vue'
import RefCardPop from '../../components/RefCardPop.vue'
import EmojiPick from '../../components/EmojiPick.vue'
import Popover from '../../components/Popover.vue'
import { atPoint, openWhile } from '../../lib/usePopover'
import { useTablet } from '../../lib/tablet'
import { pointerTravel } from '../../lib/cssZoom'
import { closeTab, doc, files, layout, loadTree, openFile, saveAll } from '../../lib/notebook'
import { isSafeInFront, startSafe } from '@nb/workspace/safeDocs'
import { isViewTab } from '@nb/workspace/viewTabs'
import { remoteError } from '@shared/remoteError'
import { provideNotebookScreen } from '@nb/screen/notebookScreen'
import NoteSidebar from '@nb/screen/NoteSidebar.vue'
import NotePane from '@nb/screen/NotePane.vue'
import NoteVarsPanel from '@nb/screen/NoteVarsPanel.vue'
import TreeMenu from '@nb/screen/TreeMenu.vue'
import { PANEL_SIDE_LOOK, sideAxis } from '@shared/panelSides'

/**
 * Блокнот — Markdown notes like in Obsidian: sections (folders) on the left, tabs, two notes side by side,
 * search through everything, voice recordings right in a note (transcribed locally). Saved while typing.
 * The screen's state and actions: @nb/screen/notebookScreen; its parts: @nb/screen/*.vue. Once opened it stays
 * (hidden in other sections — the notes as they were left); `active` — on the screen now.
 */
const props = defineProps<{ active?: boolean }>()
// left for another section: what was typed goes to the disk now (as when the screen went away)
watch(
  () => props.active,
  (on) => on === false && void saveAll(),
)
// an opened document of the safe is worked in here: what is copied stays out of the clipboard's history
watch(
  () => props.active !== false && isSafeInFront(),
  (on) => window.qa.safeInFront(on),
  { immediate: true },
)
onBeforeUnmount(() => window.qa.safeInFront(false))
const { toast, actions, events, vars, menu, images } = provideNotebookScreen()
const { msg } = toast
const { eventText, onEventMade, evCard, refCard } = events
const { varsOpen } = vars
const { treeMenu, emojiFor } = menu
/** The whole emoji list for a node: a popover where the tree's menu was. */
const emojiOpen = openWhile(emojiFor)
const { setImageInput, onImagesPicked } = images

onMounted(async () => {
  // (with the side hidden too: the safe's tabs need their names)
  startSafe().catch((e) => toast.say(remoteError(e)))
  await loadTree()
  // tabs remembered from last time: gone files close, the rest load
  const all = new Set(files.value)
  for (let i = layout.panes.length - 1; i >= 0; i--) for (const t of [...layout.panes[i].tabs]) (isViewTab(t.path) ? undefined : all.has(t.path) ? doc(t.path) : closeTab(i, t.path))
  // the very first time — a note to start with; later all tabs closed stay closed (the screen is as it was left)
  if (!layout.shown && !layout.panes.some((p) => p.tabs.length) && files.value.length) openFile(files.value[0])
  layout.shown = true
})
onBeforeUnmount(() => void saveAll())

/**
 * The tablet drawing on a board («Полотно Qvarch»): only the board takes the pen — the width handles next to it
 * (the side's, the panes') are off, a stroke near the edge never grabs them.
 */
const { state: tabletState } = useTablet()
const penOnly = computed(() => {
  const t = tabletState.value
  return t?.status.state === 'connected' && t.prefs.target.kind === 'canvas' && layout.panes.some((p) => !!p.active && isBoard(p.active))
})
// ---------- the side and the split: each on its side (the common sides), its edge dragged ----------
/** The pointer dragged along an axis: how far it went (the edge's own px). */
function dragAlong(e: PointerEvent, axis: 'row' | 'column', apply: (d: number) => void): void {
  const d = pointerTravel(e)
  const move = (ev: PointerEvent) => apply(axis === 'row' ? d(ev).x : d(ev).y)
  const up = () => {
    window.removeEventListener('pointermove', move)
    document.body.style.cursor = ''
  }
  document.body.style.cursor = axis === 'row' ? 'col-resize' : 'row-resize'
  window.addEventListener('pointermove', move)
  window.addEventListener('pointerup', up, { once: true })
}
function onSideResize(e: PointerEvent): void {
  const w0 = layout.side
  const grow = PANEL_SIDE_LOOK[layout.sideAt].grow
  dragAlong(e, 'row', (d) => (layout.side = Math.min(520, Math.max(180, w0 + grow * d))))
}
const panesEl = ref<HTMLElement>()
const splitAxis = computed(() => sideAxis(layout.splitAt))
/** The first pane's share follows the edge: the second one (at its side) shrinks as much as the first grows. */
function onSplitResize(e: PointerEvent): void {
  const s0 = layout.split
  const axis = splitAxis.value
  const size = (axis === 'row' ? panesEl.value?.clientWidth : panesEl.value?.clientHeight) || 1000
  const grow = -PANEL_SIDE_LOOK[layout.splitAt].grow
  dragAlong(e, axis, (d) => (layout.split = Math.min(0.8, Math.max(0.2, s0 + (grow * d) / size))))
}
/** The edge between two areas, by the axis they stand along (a thin line, wider to grab). */
const EDGE_LOOK = {
  row: 'tw:w-5 tw:cursor-col-resize tw:py-0 tw:px-2 tw:my-0 tw:-mx-2 tw:[&.locked]:w-1',
  column: 'tw:h-5 tw:cursor-row-resize tw:px-0 tw:py-2 tw:mx-0 tw:-my-2 tw:[&.locked]:h-1',
} as const
const edgeBase = 'tw:flex-none tw:bg-border tw:[&&]:bg-clip-content tw:z-2 tw:[transition:background-color_0.12s] tw:hover:[&:not(.locked)]:bg-accent/85 tw:[&.locked]:m-0 tw:[&.locked]:p-0 tw:[&.locked]:cursor-default tw:[&.locked]:pointer-events-none'
</script>

<template>
  <!-- the panes first, the notes' side after them — put on its side (left or right) by the flex direction -->
  <div class="nb tw:flex tw:h-full tw:min-h-0 tw:bg-bg" :style="{ flexDirection: PANEL_SIDE_LOOK[layout.sideAt].flex }">
    <!-- one or two panes of tabs: the second at its side of the first -->
    <div ref="panesEl" data-dictation="note" class="npanes tw:relative tw:flex-1 tw:min-w-0 tw:min-h-0 tw:flex" :style="{ flexDirection: PANEL_SIDE_LOOK[layout.splitAt].flex }">
      <template v-for="(p, pi) in layout.panes" :key="p.id">
        <div v-if="pi" class="psplit" :class="[edgeBase, EDGE_LOOK[splitAxis], { locked: penOnly }]" :title="penOnly ? 'Планшет рисует на доске — размер не меняется' : splitAxis === 'row' ? 'Потяните — ширина' : 'Потяните — высота'" @pointerdown.prevent="!penOnly && onSplitResize($event)"></div>
        <NotePane :p="p" :pi="pi" />
      </template>

      <Transition name="fade"><div v-if="msg" class="toast tw:absolute tw:left-[50%] tw:bottom-40 tw:[transform:translateX(-50%)] tw:py-8 tw:px-14 tw:rounded-[4px] tw:bg-border-2 tw:border tw:border-border tw:[box-shadow:var(--notebook-toast-shadow)] tw:text-[12.5px] tw:z-10">{{ msg }}</div></Transition>
      <input :ref="setImageInput" type="file" accept="image/png,image/jpeg,image/gif,image/webp,image/bmp" multiple hidden @change="onImagesPicked" />
    </div>

    <!-- sections & files / search -->
    <div v-if="!layout.sideHidden" class="nresize" :class="[edgeBase, EDGE_LOOK.row, { locked: penOnly }]" :title="penOnly ? 'Планшет рисует на доске — ширина панели не меняется' : undefined" @pointerdown.prevent="!penOnly && onSideResize($event)"></div>
    <NoteSidebar v-if="!layout.sideHidden" />

    <Teleport to="body">
      <NoteVarsPanel v-if="varsOpen" :path="varsOpen.path" :anchor="varsOpen.anchor" @close="varsOpen = undefined" />
    </Teleport>
    <Popover v-model:open="emojiOpen" :anchor="emojiFor" :place="atPoint" class="nemo tw:fixed tw:z-5000" @pointerdown.stop>
      <EmojiPick @pick="(u) => (actions.setEmoji(emojiFor!.node, u), (emojiFor = undefined))" />
    </Popover>
    <EventCard v-if="evCard" :key="evCard.id" :day="evCard.day" :id="evCard.id" :x="evCard.x" :y="evCard.y" :from="evCard.from" :path="evCard.path" @close="evCard = undefined" />
    <RefCardPop v-if="refCard" :key="refCard.url" :path="refCard.path" :url="refCard.url" :x="refCard.x" :y="refCard.y" :from="refCard.from" @close="refCard = undefined" />
    <EventModal v-if="eventText !== undefined" :text="eventText" @created="onEventMade" @close="eventText = undefined" />
    <Teleport to="body">
      <TreeMenu v-if="treeMenu" :menu="treeMenu" />
    </Teleport>
  </div>
</template>

<style scoped src="./NotebookView.css"></style>

<style src="./NotebookView.global.css"></style>
