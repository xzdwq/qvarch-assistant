<script setup lang="ts">
/**
 * A bookmark folder's popup window, its page (main/browser/folderPopup): the folder's bookmarks with their sites'
 * icons and its folders (opened here, back with the head); scrolled when long (the window is as tall as its rows,
 * up to a cap). A click opens (Ctrl / Shift — a new tab), the wheel's click — in a new tab (a folder — all inside), the popup kept open,
 * a right-click — the item's menu, a row dragged — moved; the keys as in a menu. Its size told once drawn: the
 * window is placed by it, then shown.
 */
import { computed, nextTick, onBeforeUnmount, reactive, ref, shallowRef } from 'vue'
import type { Bookmark } from '@shared/browser'
import { findBookmark } from '@shared/browser/bookmarkTree'
import type { FolderMenuPick } from '@shared/browser/bookmarkMenu'
import Icon from '../components/Icon.vue'
import { useFolderDrag } from './useFolderDrag'

const root = shallowRef<Bookmark>()
/** The folders opened inside, the deepest last (none — the folder from the bar itself). */
const trail = ref<string[]>([])
let seq = 0
/** The row lit (pointed at, or moved to with the keys); -1 — none. */
const active = ref(-1)
const badIcon = reactive(new Set<string>())
const box = ref<HTMLElement>()
const list = ref<HTMLElement>()
const head = ref<HTMLElement>()
/** The rows themselves (as tall as they are — the list around them fills the window). */
const rowsBox = ref<HTMLElement>()

const find = (id: string) => (root.value?.id === id ? root.value : findBookmark(root.value?.children ?? [], (b) => b.id === id))
const here = computed(() => {
  const id = trail.value[trail.value.length - 1]
  return id ? find(id) : root.value
})
const rows = computed(() => here.value?.children ?? [])
/** The folder above the one shown (none — the folder from the bar is shown). */
const parentId = () => (trail.value.length > 1 ? trail.value[trail.value.length - 2] : trail.value.length ? root.value?.id : undefined)

const drag = useFolderDrag({ list, here: () => here.value, parentId, moved: (id, place) => window.qa.folderPopupMove(id, place), out: (id, at, drop) => window.qa.folderPopupDragOut(id, at, drop) })
const { onRowDown, rowCls, wasDrag } = drag

const off = window.qa.onFolderPopup((d) => {
  root.value = d.folder
  seq = d.seq
  if (d.fresh) {
    trail.value = []
    active.value = -1
    if (list.value) list.value.scrollTop = 0
  } else {
    // (shown anew — a bookmark moved: the folders opened inside kept while they are still there)
    const keep = trail.value.findIndex((id) => !find(id)?.children)
    if (keep >= 0) trail.value = trail.value.slice(0, keep)
  }
  void tellSize()
})
onBeforeUnmount(off)

/** The rows drawn: their size told (as wide as the widest title, as tall as all the rows — the window caps it). */
async function tellSize(): Promise<void> {
  await nextTick()
  requestAnimationFrame(() => {
    const b = box.value
    const l = list.value
    const inner = rowsBox.value
    if (!b || !l || !inner) return
    const lines = [...inner.querySelectorAll<HTMLElement>('[data-id]'), ...(head.value ? [head.value] : [])]
    // (what is outside a row — the frame, the list's padding and its scrollbar's place)
    const outside = lines[0] ? b.offsetWidth - lines[0].offsetWidth : 0
    const w = Math.max(0, ...lines.map(naturalWidth))
    const ls = getComputedStyle(l)
    const h = (head.value?.offsetHeight ?? 0) + inner.offsetHeight + parseFloat(ls.paddingTop) + parseFloat(ls.paddingBottom) + (b.offsetHeight - b.clientHeight)
    window.qa.folderPopupSize(seq, Math.ceil(w + outside), Math.ceil(h))
  })
}

/** A row as wide as it would be with its whole title (the title — `.t`, cut when the window is narrower). */
function naturalWidth(r: HTMLElement): number {
  const s = getComputedStyle(r)
  // (the icons are SVG: no offsetWidth — their box's width)
  const parts = [...r.children]
  const own = parts.reduce((sum, c) => sum + (c.classList.contains('t') ? c.scrollWidth : c.getBoundingClientRect().width), 0)
  return parseFloat(s.paddingLeft) + parseFloat(s.paddingRight) + own + (parseFloat(s.columnGap) || 0) * Math.max(0, parts.length - 1)
}

const pick = (p?: FolderMenuPick) => window.qa.folderPopupPick(p)
/** Into a folder shown here (the list from its top). */
function enter(b: Bookmark, keys: boolean): void {
  trail.value = [...trail.value, b.id]
  active.value = keys ? 0 : -1
  if (list.value) list.value.scrollTop = 0
  void tellSize()
}
function back(): void {
  if (!trail.value.length) return
  const was = trail.value[trail.value.length - 1]
  trail.value = trail.value.slice(0, -1)
  active.value = rows.value.findIndex((b) => b.id === was)
  void tellSize()
  void nextTick(lightUp)
}
/** A row acted on: a folder — opened here; a bookmark — opened (a new tab when asked). */
function act(b: Bookmark, newTab: boolean, keys = false): void {
  if (b.children) enter(b, keys)
  else pick({ action: 'open', id: b.id, newTab })
}
function onClick(e: MouseEvent, b: Bookmark): void {
  if (!wasDrag()) act(b, e.ctrlKey || e.shiftKey || e.metaKey)
}
/** The wheel's click: a bookmark — in a new tab; a folder — all the bookmarks inside; the popup stays open. */
function onAux(e: MouseEvent, b: Bookmark): void {
  if (e.button !== 1) return
  if (b.url) pick({ action: 'open', id: b.id, newTab: true, keep: true })
  else if (b.children?.some((c) => c.url)) pick({ action: 'openAll', id: b.id, keep: true })
}
const itemMenu = (b?: Bookmark) => here.value && window.qa.folderPopupItemMenu(b?.id ?? '', here.value.id)

/** The lit row kept in sight. */
function lightUp(): void {
  list.value?.querySelectorAll<HTMLElement>('[data-id]')[active.value]?.scrollIntoView({ block: 'nearest' })
}
function step(to: number): void {
  if (!rows.value.length) return
  active.value = (to + rows.value.length) % rows.value.length
  lightUp()
}
/** The keys, as in a menu: up / down, Enter (Ctrl / Shift — a new tab), → into a folder, ← back, Esc — closed. */
const KEYS: Record<string, (e: KeyboardEvent) => void> = {
  ArrowDown: () => step(active.value + 1),
  ArrowUp: () => step(active.value < 0 ? -1 : active.value - 1),
  Home: () => step(0),
  End: () => step(-1),
  Enter: (e) => {
    const b = rows.value[active.value]
    if (b) act(b, e.ctrlKey || e.shiftKey, true)
  },
  ArrowRight: () => {
    const b = rows.value[active.value]
    if (b?.children) enter(b, true)
  },
  ArrowLeft: back,
  Backspace: back,
  Escape: () => pick(),
}
function onKey(e: KeyboardEvent): void {
  const k = KEYS[e.key]
  if (!k) return
  e.preventDefault()
  k(e)
}
window.addEventListener('keydown', onKey)
onBeforeUnmount(() => window.removeEventListener('keydown', onKey))
</script>

<template>
  <div ref="box" class="tw:flex tw:flex-col tw:w-screen tw:h-screen tw:overflow-hidden tw:border tw:border-border-2 tw:bg-pop tw:text-text tw:text-[12.5px] tw:select-none" @contextmenu.prevent>
    <!-- deeper in: the head goes back a level (a row dropped on it — into the folder above) -->
    <div v-if="trail.length" ref="head" data-back class="tw:flex-none tw:flex tw:items-center tw:gap-6 tw:py-7 tw:px-12 tw:border-b tw:border-b-border tw:text-text-2 tw:text-[12px] tw:cursor-default tw:hover:bg-hover tw:hover:text-text" :class="{ 'tw:bg-accent/18': drag.mark.value?.side === 'into' && !drag.mark.value.id }" title="Назад" @click="back">
      <Icon name="chevronLeft" :size="12" class="tw:flex-none tw:text-muted" /><span class="t tw:min-w-0 tw:truncate">{{ here?.title }}</span>
    </div>
    <div ref="list" class="tw:flex-1 tw:min-h-0 tw:overflow-y-auto tw:[scrollbar-gutter:stable] tw:p-4" @contextmenu.self.prevent="itemMenu()">
      <div ref="rowsBox">
      <div
        v-for="(b, i) in rows"
        :key="b.id"
        :data-id="b.id"
        class="tw:flex tw:items-center tw:gap-8 tw:py-6 tw:px-8 tw:rounded-r2 tw:cursor-default tw:touch-none tw:[&.on]:bg-hover tw:[&.dragging]:opacity-50 tw:[&.drop-into]:bg-accent/18 tw:[&.drop-before]:[box-shadow:inset_0_2px_0_var(--accent-edge)] tw:[&.drop-after]:[box-shadow:inset_0_-2px_0_var(--accent-edge)]"
        :class="[{ on: active === i && !drag.dragging.value }, rowCls(b.id)]"
        :title="b.url ?? b.title"
        @mousemove="active = i"
        @pointerdown="onRowDown($event, b)"
        @click="onClick($event, b)"
        @mousedown.middle.prevent
        @auxclick.prevent="onAux($event, b)"
        @contextmenu.prevent.stop="itemMenu(b)"
      >
        <Icon v-if="b.children" name="folder" :size="13" class="tw:flex-none tw:text-warn" /><img v-else-if="b.icon && !badIcon.has(b.icon)" class="tw:flex-none tw:w-14 tw:h-14" :src="b.icon" alt="" draggable="false" @error="badIcon.add(b.icon!)" /><Icon v-else name="globe" :size="13" class="tw:flex-none tw:text-muted" />
        <!-- (the title as wide as it is — the size is told by it — cut when the window is narrower) -->
        <span class="t tw:min-w-0 tw:truncate">{{ b.title || b.url }}</span>
        <Icon v-if="b.children" name="chevronRight" :size="11" class="tw:flex-none tw:ml-auto tw:text-muted" />
      </div>
      <p v-if="!rows.length" class="tw:m-0 tw:p-8 tw:text-muted tw:text-[12px]" @contextmenu.prevent="itemMenu()">Пусто</p>
      </div>
    </div>
  </div>
</template>
