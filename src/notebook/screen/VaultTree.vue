<script setup lang="ts">
import { computed, nextTick, ref, watch } from 'vue'
import type { VaultNode } from '@shared/vault'
import { findNode, treeRows, type TreeRow } from '@shared/vaultTree'
import { foldersOf, isTreeNavKey, treeNav, type NavRow } from '@shared/vaultTreeNav'
import Icon from '@renderer/components/Icon.vue'
import NodeMark from '@renderer/components/NodeMark.vue'
import AiSignalMark from '@renderer/components/AiSignalMark.vue'
import { aiSignalOf } from '@renderer/lib/aiSignals'
import { isDirty } from '@nb/workspace/noteDocs'
import { curPane, layout, openFile } from '@nb/workspace/paneLayout'
import { tree } from '@nb/workspace/vaultTreeStore'
import { noteName } from '@nb/domain/notePaths'
import { useNotebookScreen } from './notebookScreen'
import { shortDate } from '@nb/domain/noteFacts'
import { hasChatOf, headTagsOf, runsOf, treeBadges } from '@nb/workspace/treeFacts'
import { useTreeDrop } from './useTreeDrop'
import { filterByTag, shownTree } from '@nb/workspace/tagFilter'

/**
 * The vault's tree, as a file explorer: the root on top (chosen — new things go to the top), folders (sections) and
 * notes / boards, a linked pair as one plaque. The chosen row is where new things go (a folder — into it, a file —
 * beside it); it follows the note opened, unfolding its folders. A click opens (Ctrl — in a pane alongside), a double
 * click / F2 renames in place, «+» on a folder makes a note right there, drag & drop moves or links, right click —
 * the menu; the keys walk it (↑ ↓ ← → Home End Enter, F2, Delete, Esc — back to the root).
 */
const { editing, actions, transfer, menu } = useNotebookScreen()
const { focus, renaming, renameText, setRenameInput, startRename } = editing
const { newNote, newFolder, finishRename } = actions
const { openTreeMenu } = menu
const { dragPath, dropDir, pairTarget, onDragStart, onDragOver, onDrop } = useTreeDrop({ moveTo: actions.moveTo, pair: actions.pair, importDropped: transfer.importDropped })

/** The rows: the tag's notes only (their folders unfolded) while a tag is chosen, else the whole tree. */
const rows = computed(() => (shownTree.value ? treeRows(shownTree.value.tree, shownTree.value.dirs, layout.sort) : treeRows(tree.value, layout.open, layout.sort)))
const isOpen = (path: string) => (shownTree.value ? shownTree.value.dirs.includes(path) : layout.open.includes(path))
/** A note's row: its name; its first line's tags and its components (chips); its date. A first line's tag as a chip: 5 characters at most, a longer one cut with «…» (the whole — in the hint). */
const CHIP_CHARS = 5
const chipWord = (t: string) => (t.length > CHIP_CHARS ? `${t.slice(0, CHIP_CHARS - 1)}…` : t)
/** The chips line's hint: the tags in full, the components. */
const chipsTitle = (n: VaultNode) =>
  [headTagsOf(n).length ? `Теги: ${headTagsOf(n).map((t) => `#${t}`).join(', ')}` : '', hasChatOf(n) ? 'Чат в заметке' : '', runsOf(n).length ? `Компоненты: ${runsOf(n).join(', ')}` : ''].filter(Boolean).join('\n')
/** The badge's words: with how many it is shared, a folder — whole or some of its documents. */
function shareTitle(n: VaultNode): string {
  const b = treeBadges.value.get(n.path)
  if (!b) return ''
  const who = b.people ? `людей: ${b.people}` : 'пока ни с кем, кроме вас (или сервер не на связи)'
  if (!n.dir) return `Общий документ — ${who}`
  return `${b.whole ? 'Общая папка' : 'Общие документы в папке'} — ${who}`
}
/** A row's indent step and where a folder's chevron is centred in its row (px): the lines hang from there. */
const STEP = 14
const lineX = (col: number) => 12 + col * STEP
/**
 * A row's lines to the folders it is in: the folders above with more after them — a line through; its own folder's —
 * down to it (└ at the last thing) with a stroke to it (a pair's second row only carries the line on).
 */
function guides(r: TreeRow): Array<{ x: number; full: boolean; w?: number }> {
  if (!r.depth) return []
  const out: Array<{ x: number; full: boolean; w?: number }> = []
  for (let j = 0; j < r.depth - 1; j++) if (r.rails[j + 1]) out.push({ x: lineX(j), full: true })
  const own = lineX(r.depth - 1)
  if (r.grp === 'bot') return r.last ? out : [...out, { x: own, full: true }]
  out.push({ x: own, full: !r.last, w: r.node.dir ? 6 : 20 })
  return out
}
/** A folder folded / unfolded. */
function setOpen(path: string, on: boolean): void {
  const i = layout.open.indexOf(path)
  if (on && i < 0) layout.open.push(path)
  if (!on && i >= 0) layout.open.splice(i, 1)
}
/** The node clicked is the tree's focus (new things go there); a folder: folded / unfolded; a note: opened. */
function clickRow(n: VaultNode, e: MouseEvent): void {
  focus.value = n.path
  if (n.dir) return setOpen(n.path, !layout.open.includes(n.path))
  openFile(n.path, { newPane: e.ctrlKey || e.metaKey })
}

// ---------- the focus: seen, followed, walked by the keys ----------
const treeEl = ref<HTMLElement>()
/** The chosen row brought into sight (after the folders it is in unfolded). */
function showFocus(): void {
  void nextTick(() => {
    const p = focus.value
    if (p) treeEl.value?.querySelector(`[data-path="${CSS.escape(p)}"]`)?.scrollIntoView({ block: 'nearest' })
  })
}
// the note shown in the pane is the chosen row (its folders unfolded); every note closed — a chosen file let go
watch(
  () => curPane()?.active,
  (p) => {
    if (!p) {
      const f = focus.value && findNode(tree.value, focus.value)
      if (f && !f.dir) focus.value = undefined
      return
    }
    if (p === focus.value || !findNode(tree.value, p)) return
    focus.value = p
    foldersOf(p).forEach((d) => setOpen(d, true))
    showFocus()
  },
  { immediate: true },
)
/** The rows as the keys see them. */
const navRows = computed<NavRow[]>(() => rows.value.map((r) => ({ path: r.node.path, dir: !!r.node.dir, depth: r.depth, open: !!r.node.dir && isOpen(r.node.path) })))
/** The tree's own keys beside the walking ones: rename, delete, back to the root. */
const TREE_KEYS: Partial<Record<string, () => void>> = {
  F2: () => focus.value && void startRename(focus.value),
  Delete: () => {
    const n = focus.value && findNode(tree.value, focus.value)
    if (n) void actions.remove(n)
  },
  Escape: () => (focus.value = undefined),
}
function onTreeKey(e: KeyboardEvent): void {
  // (the rename field keeps its own keys)
  if (renaming.value || e.ctrlKey || e.altKey || e.metaKey) return
  const own = TREE_KEYS[e.key]
  if (own) {
    e.preventDefault()
    return own()
  }
  if (!isTreeNavKey(e.key)) return
  e.preventDefault()
  const act = treeNav(navRows.value, focus.value, e.key)
  if (!act) return
  if (act.unfold) setOpen(act.unfold, true)
  if (act.fold) setOpen(act.fold, false)
  if (act.activate) openFile(act.activate)
  if (act.focus) {
    focus.value = act.focus
    showFocus()
  }
}
</script>

<template>
  <div
    ref="treeEl"
    tabindex="0"
    class="ntree tw:flex-1 tw:min-h-0 tw:overflow-y-auto tw:pt-0 tw:pr-6 tw:pb-20 tw:pl-6 tw:outline-none tw:[&.drop]:[box-shadow:inset_0_0_0_1px_rgb(var(--accent-rgb)/0.5)]"
    :class="{ drop: dropDir === '' }"
    @dragover.prevent="onDragOver(undefined, $event)"
    @dragleave.self="dragPath || (dropDir = undefined)"
    @drop.prevent="onDrop($event)"
    @dragend="(dragPath = undefined), (dropDir = undefined)"
    @contextmenu.prevent="openTreeMenu($event)"
    @click.self="focus = undefined"
    @keydown="onTreeKey"
  >
    <!-- the root: chosen — new things go to the top -->
    <div class="nroot tw:group/root tw:sticky tw:top-0 tw:z-2 tw:flex tw:items-center tw:gap-6 tw:h-28 tw:mb-2 tw:px-6 tw:rounded-r2 tw:bg-bg tw:text-muted tw:text-[11px] tw:font-semibold tw:uppercase tw:tracking-[0.06em] tw:cursor-pointer tw:select-none tw:hover:text-text tw:[&.sel]:bg-accent/14 tw:[&.sel]:text-accent-fg" :class="{ sel: !focus }" title="Корень: новые заметки и разделы — сюда" @click="focus = undefined">
      <Icon name="notebook" :size="13" class="tw:flex-none" /><span class="tw:flex-1 tw:min-w-0 tw:truncate">Заметки</span>
      <button class="tw:inline-flex tw:items-center tw:justify-center tw:flex-none tw:w-20 tw:h-20 tw:p-0 tw:border-0 tw:rounded-r1 tw:bg-transparent tw:text-muted tw:hover:bg-wash/10 tw:hover:text-text tw:invisible tw:group-hover/root:visible" title="Новая заметка в корне" @click.stop="newNote('')"><Icon name="filePlus" :size="13" /></button>
      <button class="tw:inline-flex tw:items-center tw:justify-center tw:flex-none tw:w-20 tw:h-20 tw:p-0 tw:border-0 tw:rounded-r1 tw:bg-transparent tw:text-muted tw:hover:bg-wash/10 tw:hover:text-text tw:invisible tw:group-hover/root:visible" title="Новый раздел в корне" @click.stop="newFolder('')"><Icon name="folderPlus" :size="13" /></button>
    </div>
    <!-- the tree filtered by a tag: which, and off -->
    <div v-if="layout.tag" class="tw:sticky tw:top-30 tw:z-1 tw:flex tw:items-center tw:gap-6 tw:mb-4 tw:py-3 tw:px-6 tw:rounded-r2 tw:bg-accent/16 tw:text-accent-fg tw:text-[12px] tw:whitespace-nowrap">
      <Icon name="tag" :size="12" /><span class="tw:min-w-0 tw:truncate">#{{ layout.tag }}</span><span v-if="shownTree" class="tw:text-muted">· {{ rows.filter((r) => !r.node.dir).length }}</span>
      <span class="tw:flex-1"></span>
      <button class="tw:inline-flex tw:p-2 tw:border-0 tw:rounded-r2 tw:bg-transparent tw:text-accent-fg tw:hover:bg-wash/8" title="Снять фильтр по тегу" @click="filterByTag(undefined)"><Icon name="x" :size="12" /></button>
    </div>
    <div
      v-for="r in rows"
      :key="r.node.path"
      class="nrow tw:group/nrow tw:relative tw:flex tw:items-center tw:gap-5 tw:h-27 tw:pr-6 tw:rounded-r2 tw:text-text-2 tw:text-[13px] tw:cursor-pointer tw:select-none tw:[&:not(.dir)]:h-auto tw:[&:not(.dir)]:min-h-38 tw:[&:not(.dir)]:py-3 tw:hover:not-[&.cur]:not-[&.sel]:not-[&.drop]:not-[&.grp-top]:not-[&.grp-bot]:not-[&.pairdrop]:bg-wash/5 tw:[&.cur]:not-[&.sel]:not-[&.drop]:not-[&.grp-top]:not-[&.grp-bot]:not-[&.pairdrop]:bg-accent/20 tw:[&.cur]:text-text-hi tw:[&.sel]:not-[&.drop]:not-[&.grp-top]:not-[&.grp-bot]:not-[&.pairdrop]:bg-wash/6 tw:[&.drop]:not-[&.grp-top]:not-[&.grp-bot]:not-[&.pairdrop]:bg-accent/25 tw:[&.drop]:not-[&.grp-top]:not-[&.grp-bot]:not-[&.pairdrop]:[box-shadow:inset_0_0_0_1px_rgb(var(--accent-rgb)/0.7)] tw:[&.grp-top]:not-[&.grp-bot]:not-[&.pairdrop]:bg-accent/7 tw:[&.grp-bot]:not-[&.pairdrop]:bg-accent/7 tw:[&.grp-top]:not-[&.grp-bot]:not-[&.pairdrop]:[box-shadow:inset_3px_0_0_rgb(var(--accent-rgb)/0.75)] tw:[&.grp-bot]:not-[&.pairdrop]:[box-shadow:inset_3px_0_0_rgb(var(--accent-rgb)/0.75)] tw:[&.grp-top]:mt-2 tw:[&.grp-top]:not-[&.grp-bot]:rounded-[4px_4px_0_0] tw:[&.grp-bot]:mb-2 tw:[&.grp-bot]:rounded-[0_0_4px_4px] tw:[&.grp-top]:hover:not-[&.grp-bot]:not-[&.cur]:bg-accent/13 tw:[&.grp-bot]:hover:not-[&.cur]:bg-accent/13 tw:[&&]:[&.grp-top]:[&.cur]:not-[&.grp-bot]:bg-accent/22 tw:[&&]:[&.grp-bot]:[&.cur]:bg-accent/22 tw:[&.pairdrop]:bg-accent/22 tw:[&.pairdrop]:[box-shadow:var(--shadow-ring-accent)]"
      :class="{ dir: r.node.dir, cur: !r.node.dir && curPane()?.active === r.node.path, sel: focus === r.node.path && (r.node.dir || curPane()?.active !== r.node.path), drop: r.node.dir && dropDir === r.node.path, pairdrop: pairTarget === r.node.path, [`grp-${r.grp}`]: !!r.grp }"
      :style="{ paddingLeft: `${6 + r.depth * 14}px` }"
      :title="r.node.path"
      :data-path="r.node.path"
      draggable="true"
      @dragstart="onDragStart(r.node, $event)"
      @dragover.prevent.stop="onDragOver(r.node, $event)"
      @drop.prevent.stop="onDrop($event)"
      @click="clickRow(r.node, $event)"
      @dblclick="r.node.dir || startRename(r.node.path)"
      @contextmenu.prevent.stop="openTreeMenu($event, r.node)"
      @keydown.f2="startRename(r.node.path)"
    >
      <!-- the lines to the folders it is in -->
      <template v-for="(g, gi) in guides(r)" :key="gi">
        <span class="tw:absolute tw:top-0 tw:w-1 tw:bg-border-2 tw:pointer-events-none" :class="g.full ? 'tw:bottom-0' : 'tw:h-1/2'" :style="{ left: `${g.x}px` }"></span>
        <span v-if="g.w" class="tw:absolute tw:top-1/2 tw:h-1 tw:bg-border-2 tw:pointer-events-none" :style="{ left: `${g.x}px`, width: `${g.w}px` }"></span>
      </template>
      <Icon v-if="r.node.dir" :name="isOpen(r.node.path) ? 'chevronDown' : 'chevronRight'" :size="12" class="chev tw:[&&]:flex-none tw:text-muted" />
      <NodeMark v-if="r.node.dir && r.node.emoji" :emoji="r.node.emoji" :color="r.node.color" icon="folder" :size="14" class="fic tw:[&&]:flex-none tw:[&&]:text-accent-fg" />
      <Icon v-else-if="r.node.dir" :name="isOpen(r.node.path) ? 'folderOpen' : 'folder'" :size="14" class="fic tw:[&&]:flex-none" :class="r.node.color ? 'tw:text-data' : 'tw:text-accent-fg'" :style="r.node.color ? { '--c': r.node.color } : {}" />
      <AiSignalMark v-else-if="aiSignalOf(r.node.path)" :signal="aiSignalOf(r.node.path)!" :size="13" class="tw:ml-17" />
      <NodeMark v-else-if="r.node.emoji" :emoji="r.node.emoji" :color="r.node.color" icon="note" :size="13" class="fic emo tw:[&&]:flex-none tw:[&&]:text-accent-fg tw:ml-14 tw:-mr-3" />
      <span v-else-if="r.node.color" class="fmark tw:flex-none tw:w-10 tw:h-10 tw:mt-0 tw:mr-2 tw:mb-0 tw:ml-19 tw:rounded-r2" :style="{ background: r.node.color }"></span>
      <Icon v-else :name="r.node.board ? 'presentation' : 'note'" :size="13" class="fic note tw:[&&]:flex-none tw:ml-17 tw:text-muted" />
      <input
        v-if="renaming === r.node.path"
        :ref="setRenameInput"
        v-model="renameText"
        class="rin tw:flex-1 tw:min-w-0 tw:py-2 tw:px-5 tw:rounded-r2 tw:border tw:border-accent tw:bg-bg tw:text-text tw:[font-style:inherit] tw:[font-variant:inherit] tw:[font-weight:inherit] tw:font-stretch-[inherit] tw:[line-height:inherit] tw:font-[inherit] tw:[&&]:text-[13px] tw:outline-none"
        spellcheck="false"
        @click.stop
        @keydown.enter.prevent="finishRename(true)"
        @keydown.esc.prevent="finishRename(false)"
        @blur="finishRename(true)"
      />
      <span v-else-if="r.node.dir" class="nname tw:flex-1 tw:min-w-0 tw:overflow-hidden tw:text-ellipsis tw:whitespace-nowrap">{{ r.node.name }}</span>
      <span v-else class="ncol tw:flex-1 tw:min-w-0 tw:flex tw:flex-col tw:leading-[1.2]">
        <span class="nname tw:flex-1 tw:min-w-0 tw:overflow-hidden tw:text-ellipsis tw:whitespace-nowrap">{{ r.node.name }}</span>
        <!-- the first line's tags and the runnable components: one line, the rest hidden behind «…» -->
        <span v-if="runsOf(r.node).length || headTagsOf(r.node).length || hasChatOf(r.node)" class="tw:block tw:min-w-0 tw:my-2 tw:overflow-hidden tw:text-ellipsis tw:whitespace-nowrap tw:leading-14 tw:text-dim tw:text-[10px]" :title="chipsTitle(r.node)"><b v-for="t in headTagsOf(r.node)" :key="`#${t}`" class="tw:inline-block tw:mr-3 tw:px-4 tw:rounded-r1 tw:bg-tag-chip tw:font-normal tw:text-tag-chip-fg">{{ chipWord(t) }}</b><b v-if="hasChatOf(r.node)" class="tw:inline-block tw:mr-3 tw:px-4 tw:rounded-r1 tw:bg-accent/18 tw:font-data tw:font-normal tw:text-accent-fg">chat</b><b v-for="c in runsOf(r.node)" :key="c" class="tw:inline-block tw:mr-3 tw:px-4 tw:rounded-r1 tw:bg-wash/7 tw:font-data tw:font-normal tw:text-text-2">{{ c }}</b></span>
        <small class="vtree-date">{{ shortDate(r.node.ctime) }}</small>
      </span>
      <!-- a folder: a new note right in it -->
      <button v-if="r.node.dir && renaming !== r.node.path" class="tw:inline-flex tw:items-center tw:justify-center tw:flex-none tw:w-20 tw:h-20 tw:p-0 tw:border-0 tw:rounded-r1 tw:bg-transparent tw:text-muted tw:hover:bg-wash/10 tw:hover:text-text tw:hidden tw:group-hover/nrow:inline-flex" :title="`Новая заметка в «${r.node.name}»`" @click.stop="newNote(r.node.path)"><Icon name="filePlus" :size="12" /></button>
      <!-- a folder: what is right in it (its folders and documents, not theirs) -->
      <span v-if="r.items !== undefined && renaming !== r.node.path" class="tw:flex-none tw:font-data tw:text-[10.5px] tw:text-dim" :title="`В папке: ${r.items} (папки и документы, без вложенных)`">{{ r.items }}</span>
      <span v-if="treeBadges.get(r.node.path)" class="tw:inline-flex tw:flex-none tw:items-center tw:gap-2 tw:h-16 tw:px-4 tw:rounded-[8px] tw:font-data tw:text-[10.5px] tw:[&.whole]:bg-accent/16 tw:[&.whole]:text-accent-fg tw:[&.part]:bg-warn/16 tw:[&.part]:text-warn-fg" :class="treeBadges.get(r.node.path)!.whole ? 'whole' : 'part'" :title="shareTitle(r.node)"><Icon name="users" :size="10" /><template v-if="treeBadges.get(r.node.path)!.people">{{ treeBadges.get(r.node.path)!.people }}</template></span>
      <span v-if="r.node.pair" class="npair tw:inline-flex tw:flex-none tw:text-accent-fg tw:group-[.grp-top]/nrow:not-group-[.grp-bot]/nrow:hidden tw:group-[.grp-bot]/nrow:hidden" :title="'Связано с: ' + noteName(r.node.pair)"><Icon name="link" :size="11" /></span>
      <span v-if="!r.node.dir && isDirty(r.node.path)" class="ndot tw:flex-none tw:w-6 tw:h-6 tw:rounded-[50%] tw:bg-warn" title="Сохраняется…"></span>
    </div>
    <div v-if="!rows.length && layout.tag" class="nempty tw:py-12 tw:px-10 tw:text-muted tw:text-[12.5px]">Нет заметок с #{{ layout.tag }}</div>
    <div v-else-if="!rows.length" class="nempty tw:py-12 tw:px-10 tw:text-muted tw:text-[12.5px]">
      Пока пусто.
      <button class="lnk tw:inline-flex tw:items-center tw:gap-4 tw:p-0 tw:border-0 tw:[background:none] tw:text-accent-fg tw:text-[12px] tw:[.zoom_&]:inline-flex tw:[.zoom_&]:items-center tw:[.zoom_&]:justify-center tw:[.zoom_&]:h-20 tw:[.zoom_&]:min-w-20 tw:[.zoom_&]:py-0 tw:[.zoom_&]:px-4 tw:[.zoom_&]:border-0 tw:[.zoom_&]:rounded-none tw:[.zoom_&]:bg-transparent tw:[.zoom_&]:text-muted tw:[.zoom_&]:text-[11px] tw:[.zoom_&]:hover:bg-wash/8 tw:[.zoom_&]:hover:text-text tw:hover:enabled:not-[.zoom_&]:bg-hover tw:hover:enabled:not-[.zoom_&]:border-border-3" @click="newNote('')">Создать заметку</button>
    </div>
  </div>
</template>
