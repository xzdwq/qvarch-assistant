<script setup lang="ts">
import FoldHead from '../../ui/FoldHead.vue'
import { useBlockFold } from '../../ui/blockFold'
import { useBlockReadonly } from '../../ui/blockReadonly'
import { computed, nextTick, onBeforeUnmount, onMounted, ref, watch } from 'vue'
import { cellVAlign, checkCell, columnTotal, columnType, coveredBy, isChecked, isHiddenColumn, mergeAt, selectOptions, setBoard, setColumnType, shownValue, type BoardBy, type ColumnType } from './model'
import DragChip from '@renderer/components/DragChip.vue'
import HeightGrip from '../../ui/HeightGrip.vue'
import TableHead from './TableHead.vue'
import TableCellView from './TableCellView.vue'
import TableHiddenCell from './TableHiddenCell.vue'
import TableOptionPick from './TableOptionPick.vue'
import TableBoard from './TableBoard.vue'
import CodeArea from '@renderer/components/CodeArea.vue'
import Icon from '@renderer/components/Icon.vue'
import ContextMenu from '@renderer/components/ContextMenu.vue'
import TableTools from './TableTools.vue'
import TableMenu from './TableMenu.vue'
import { useTableDoc } from './useTableDoc'
import { useTableVar } from './useTableVar'
import { useTableEditing } from './useTableEditing'
import { useTableSelection } from './useTableSelection'
import { useColumnWidths } from './useColumnWidths'
import { useColumnDrag } from './useColumnDrag'
import { provideTableScreen } from './tableScreen'
import TableImportDialog from './import/TableImportDialog.vue'
import { useTableImport } from './import/useTableImport'
import { useTablePaste } from './import/useTablePaste'

/**
 * A table of the notebook, edited as a table: cells typed into right away (Tab — the next one, Enter — the
 * one below, Shift+Enter — a new line inside the cell); a «+» on the border between two columns / two rows puts
 * one there; a column's right edge is dragged for its width (double click — back to «by the content»); a
 * column's ▾ — insert, move, group, align, sort, hide (dots, the value copied by its button), delete; a row's handle — insert, delete. The file keeps a GFM table, its
 * columns lined up (the widths, the sums, the merged cells — in a comment over it). Cells dragged over (or
 * Shift+click) — merged by the button under the table; a right click — copied, emptied, their rows / columns deleted;
 * a column's ▾ — its sum under it.
 * «Из переменной» (TableTools): filled from a value of the note. Every table is a variable of the note too (its rows as
 * objects — code reads it by its name). Seen as JSON too; copied / saved as Excel or CSV.
 */
const props = defineProps<{ src: string; autofocus?: boolean; path?: string; line?: number; onChange?: (src: string) => void; onExit?: (dir: 1 | -1) => void }>()
/** Folded to its head (the host's fold, kept per block): the chevron at the head's start. */
const fold = useBlockFold()
const readonly = useBlockReadonly()
const { t, save: saveDoc } = useTableDoc(() => props.src, (md) => props.onChange?.(md))
// ---------- its variable in the note: the name given kept in the file with any edit ----------
const tv = useTableVar(t, () => ({ path: props.path, line: props.line }))
const save = (now?: boolean) => {
  tv.keepName()
  saveDoc(now)
}
const root = ref<HTMLElement>()
const tableEl = ref<HTMLTableElement>()
const menuRef = ref<InstanceType<typeof TableMenu>>()
const editing = useTableEditing(t, save, root, (dir) => props.onExit?.(dir), readonly)
const { edit, isEdit, leaveCell, blurCell, focusCell, onKey, setCell, addRow, delRows, addCol, delCols, setTotal, setAlign, setAlignV, hideCol, sortBy } = editing
const selection = useTableSelection(t, save, root, { isEdit, focusCell, delRows, delCols }, readonly)
const { sel, inSel, selCells, canMerge, cellDown, cellEnter, doMerge, curMerge, doUnmerge, onFocusCell, cellMenu, onCellMenu, cellItems } = selection
// ---------- cells from outside: a file / the clipboard imported, a spreadsheet's block pasted ----------
const imp = useTableImport(t, save)
useTablePaste(t, save, root, { sel, edit }, imp.offerGrid)
const widths = useColumnWidths(t, save, tableEl)
const { fixed } = widths
// ---------- the columns dragged: the table shown as it will be ----------
const scrollEl = ref<HTMLElement>()
const drag = useColumnDrag(t, save, { root: () => tableEl.value, scroller: () => scrollEl.value }, () => {
  edit.value = undefined
  sel.value = undefined
})
const view = drag.view
const colStyle = (c: number) => (fixed() ? { width: `${view.value.widths![c] || 160}px` } : {})
// ---------- scrolled inside: how tall ----------
const dragH = ref<number>()
const height = computed(() => dragH.value ?? t.value.height)
/** Its height now (its rows may take less than it is given). */
const shownH = ref(Infinity)
const seen = new ResizeObserver(() => (shownH.value = scrollEl.value?.offsetHeight || Infinity))
watch(scrollEl, (el, was) => {
  if (was) seen.unobserve(was)
  if (el) seen.observe(el)
  else shownH.value = Infinity
})
onBeforeUnmount(() => seen.disconnect())
function keepHeight(h: number): void {
  dragH.value = undefined
  t.value.height = h
  save(true)
}

// ---------- the columns' totals (a sum, an average…) ----------
const totals = computed(() => new Map((view.value.totals ?? []).map((x) => [x.c, columnTotal(view.value, x)] as const)))
const totalOf = (c: number) => totals.value.get(c)
// ---------- merged cells ----------
const span = (r: number, c: number) => {
  const m = mergeAt(view.value, r, c)
  return m ? { rowspan: m.rs, colspan: m.cs } : {}
}
/** A row's first cell drawn (the others before it are under a merge from above) — the row's handles are there. */
const firstShown = (r: number) => {
  for (let c = 0; c < view.value.head.length; c++) if (!coveredBy(view.value, r, c)) return c
  return -1
}
const openMenu = (kind: 'col' | 'row', i: number, e: MouseEvent) => menuRef.value?.open(kind, i, e)
provideTableScreen({ view, readonly, save, editing, selection, widths, drag, openMenu })
/** Seen as JSON: its value in the note — the rows as objects (the head — their keys). */
const asJson = ref(false)
const objects = computed(() => shownValue(t.value))
// ---------- typed columns: a box ticked, a choice picked, the board ----------
function toggleCheck(r: number, c: number): void {
  setCell(r, c, checkCell(!isChecked(t.value.rows[r][c])))
  save(true)
}
/** A value picked for a cell (a date in the calendar). */
function setPicked(r: number, c: number, v: string): void {
  setCell(r, c, v)
  save(true)
}
function setType(c: number, type: ColumnType): void {
  setColumnType(t.value, c, type)
  save(true)
}
function showBoard(c: BoardBy | undefined): void {
  setBoard(t.value, c)
  save(true)
}
/** A choice column's cell typed in: its field (the values are offered under it). */
const pickAt = ref<HTMLElement>()
watch(edit, async (e) => {
  pickAt.value = undefined
  if (!e || e.r < 0 || columnType(t.value, e.c) !== 'select') return
  await nextTick()
  pickAt.value = root.value?.querySelector<HTMLElement>(`[data-rc="${e.r}:${e.c}"]`) ?? undefined
})
function pickOption(v: string): void {
  const e = edit.value
  if (!e) return
  setCell(e.r, e.c, v)
  leaveCell(e.r, e.c)
}
/** A card clicked: the table again, at that row. */
function boardOpen(cell: { r: number; c: number }): void {
  showBoard(undefined)
  void focusCell(cell.r, cell.c)
}
onMounted(() => {
  if (props.autofocus) void focusCell(-1, 0)
})
defineExpose({ focusFirst: () => focusCell(-1, 0), focusLast: () => focusCell(t.value.rows.length - 1, 0) })
</script>

<template>
  <div ref="root" class="bt tw:relative tw:flow-root tw:contain-[inline-size] tw:min-w-0">
    <TableTools v-model:asJson="asJson" :table="t" :path="path" :line="line" :table-var="tv" @commit="save(true)" @import="imp.importFrom" @board="showBoard" />
    <template v-if="!fold || fold.open">
    <p v-if="imp.error.value" class="bt-err tw:my-4 tw:text-warn-fg tw:text-[12px]">{{ imp.error.value }}</p>
    <TableImportDialog v-if="imp.book.value" v-model:head-row="imp.headRow.value" :book="imp.book.value" :sheet="imp.sheet.value" :sheet-index="imp.sheetIndex.value" @pick="imp.pickSheet" @apply="imp.apply" @cancel="imp.cancel" />
    <div v-if="asJson" class="bt-json" :style="t.height ? { '--out-h': `${height}px` } : undefined"><CodeArea :model-value="JSON.stringify(objects, null, 2)" lang="json" readonly :min-height="24" /></div>
    <TableBoard v-else-if="t.board !== undefined" :table="t" :by="t.board" :height="t.height && height" @change="(edit) => (edit(t), save(true))" @open="boardOpen" />
    <!-- (as wide as the table: its bottom edge is under the table, its scrollbar beside it) -->
    <div v-else class="tw:w-fit tw:max-w-[calc(100%+24px)] tw:-ml-24">
    <!-- (the room under the table is for the «+» on its last border: without it the box would scroll by those few px) -->
    <div ref="scrollEl" class="bt-scroll tw:relative tw:max-w-full tw:pr-12 tw:pb-10 tw:pl-24 tw:overflow-x-auto" :class="t.height ? 'tw:mt-6 tw:overflow-y-auto' : 'tw:mt-0 tw:-mb-10 tw:pt-10 tw:pointer-events-none'" :style="t.height ? { maxHeight: `${height}px` } : undefined">
      <table class="tw:group/g33 tw:pointer-events-auto tw:border-separate tw:[border-spacing:0] tw:border tw:border-border-2 tw:rounded-[8px] tw:text-[0.92em] tw:[&.fixed-cols]:table-fixed tw:[&.fixed-cols]:w-max" ref="tableEl" :class="{ 'fixed-cols': fixed() }">
        <colgroup><col v-for="(_, c) in view.head" :key="c" :style="colStyle(c)" /></colgroup>
        <TableHead />
        <tbody>
          <tr class="tw:group/g34 tw:relative" v-for="(row, r) in view.rows" :key="r">
            <template v-for="(cell, c) in row" :key="c">
            <td :data-flip="`${r}:${drag.originCol(c)}`" class="tw:group/g32 tw:min-w-90 tw:max-w-420 tw:[&.sel]:bg-accent/16 tw:group-[.fixed-cols]/g33:min-w-0 tw:group-[.fixed-cols]/g33:max-w-none tw:p-0 tw:border-r tw:border-r-border tw:border-b tw:border-b-border tw:align-top tw:[&.lastcol]:border-r-0 tw:group-last/g34:border-b-0 tw:[&.tolast]:not-group-last/g34:border-b-0" v-if="!coveredBy(view, r, c)" v-bind="span(r, c)" :class="{ sel: inSel(r, c) || drag.isDragged(c), tolast: (mergeAt(view, r, c)?.rs ?? 1) + r === view.rows.length, lastcol: c + (mergeAt(view, r, c)?.cs ?? 1) === view.head.length }" :style="{ verticalAlign: cellVAlign(view, c, !!mergeAt(view, r, c)) }" @pointerdown="cellDown($event, r, c)" @pointerenter="cellEnter(r, c)" @contextmenu="onCellMenu($event, r, c)">
              <template v-if="c === firstShown(r)">
                <button class="nb-edit bt-rh tw:absolute tw:top-7 tw:-left-19 tw:inline-flex tw:items-center tw:justify-center tw:w-16 tw:h-20 tw:p-0 tw:border-0 tw:rounded-[4px] tw:bg-transparent tw:text-muted tw:opacity-0 tw:group-hover/g34:not-group-focus-within/g34:opacity-100 tw:group-focus-within/g34:opacity-100 tw:hover:bg-hover tw:hover:text-text tw:hover:enabled:border-border-3" title="Строка: вставить, удалить" @mousedown.prevent @click="openMenu('row', r, $event)"><Icon name="grip" :size="12" /></button>
                <button class="nb-edit bt-plus row tw:absolute tw:z-3 tw:inline-flex tw:items-center tw:justify-center tw:w-18 tw:h-18 tw:p-0 tw:border tw:border-border-2 tw:rounded-[50%] tw:bg-pop tw:text-text-2 tw:opacity-0 tw:[transition:opacity_0.1s] tw:-left-21 tw:-bottom-9 tw:group-hover/g34:opacity-100 tw:hover:border-accent tw:hover:bg-accent tw:hover:text-on-accent-btn" title="Вставить строку здесь" @mousedown.prevent @click="(addRow(r + 1), focusCell(r + 1, 0))"><Icon name="plus" :size="11" /></button>
              </template>
              <textarea class="tw:group-[.sel]/g32:select-none tw:block tw:w-full tw:min-h-0 tw:pt-7 tw:pr-26 tw:pb-7 tw:pl-10 tw:border-0 tw:rounded-none tw:bg-transparent tw:text-text tw:[font-style:inherit] tw:[font-variant:inherit] tw:[font-weight:inherit] tw:font-stretch-[inherit] tw:[font-size:inherit] tw:font-[inherit] tw:[&&]:leading-[1.45] tw:resize-none tw:field-sizing-content tw:outline-none tw:focus:[box-shadow:inset_0_0_0_2px_rgb(var(--accent-rgb)/0.7)]" v-if="isEdit(r, c)" :data-rc="`${r}:${c}`" :value="cell" rows="1" spellcheck="false" :style="{ textAlign: view.align[c] ?? 'left' }" @input="setCell(r, c, ($event.target as HTMLTextAreaElement).value)" @keydown="onKey($event, r, c)" @focus="onFocusCell(r, c)" @blur="blurCell($event, r, c)"></textarea>
              <div v-else class="cv tw:min-h-[calc(1.45em+14px)] tw:max-w-420 tw:pt-7 tw:pr-26 tw:pb-7 tw:pl-10 tw:overflow-hidden tw:leading-[1.45] tw:text-ellipsis tw:whitespace-nowrap tw:cursor-text tw:[&.wrap]:whitespace-pre-wrap tw:[&.wrap]:[word-break:break-word] tw:group-[.fixed-cols]/g33:max-w-none" :class="{ wrap: view.wrap }" :style="{ textAlign: view.align[c] ?? 'left' }" :title="!view.wrap && cell.length > 24 && !isHiddenColumn(view, c) ? cell.slice(0, 2000) : undefined"><TableHiddenCell v-if="isHiddenColumn(view, c)" :text="cell" /><TableCellView v-else :type="columnType(view, c)" :text="cell" @toggle="toggleCheck(r, c)" @set="(v) => setPicked(r, c, v)" /></div>
            </td>
            </template>
          </tr>
          <!-- (no rows left: there is no row's border to put one at) -->
          <tr v-if="!view.rows.length && !readonly">
            <td :colspan="view.head.length" class="tw:p-0">
              <button class="nb-edit tw:flex tw:items-center tw:gap-6 tw:w-full tw:h-30 tw:py-0 tw:px-10 tw:border-0 tw:bg-transparent tw:text-muted tw:text-[12px] tw:whitespace-nowrap tw:hover:bg-hover tw:hover:text-text" title="Добавить первую строку" @mousedown.prevent @click="(addRow(0), focusCell(0, 0))"><Icon name="plus" :size="12" />Строка</button>
            </td>
          </tr>
        </tbody>
        <tfoot v-if="totals.size" :class="{ 'tw:sticky tw:bottom-0 tw:z-4': t.height }">
          <tr class="tw:group/g35">
            <td class="tw:min-w-90 tw:max-w-420 tw:border-t tw:border-t-border-2 tw:border-b-0 tw:bg-panel-2 tw:group-[.fixed-cols]/g33:min-w-0 tw:group-[.fixed-cols]/g33:max-w-none tw:p-0 tw:border-r tw:border-r-border tw:align-top tw:last:border-r-0" v-for="(_, c) in view.head" :key="c" :style="{ textAlign: view.align[c] ?? 'left' }">
              <span v-if="totalOf(c)" class="bt-sum tw:block tw:py-5 tw:px-10 tw:text-accent-fg tw:font-data tw:text-[0.95em] tw:tabular-nums tw:font-semibold" :title="totalOf(c)!.title">{{ totalOf(c)!.text }}</span>
            </td>
          </tr>
        </tfoot>
      </table>
    </div>
    <HeightGrip v-if="t.height" class="tw:mr-12 tw:ml-24" :height="Math.min(height ?? Infinity, shownH)" @drag="(h) => (dragH = h)" @done="keepHeight" />
    </div>
    <HeightGrip v-if="t.height && (asJson || t.board !== undefined)" :height="height ?? t.height" @drag="(h) => (dragH = h)" @done="keepHeight" />
    <DragChip v-if="drag.source.value" v-bind="drag.at.value" :label="drag.label.value" :icon="drag.source.value.kind === 'group' ? 'layers' : 'columns'" />
    <div v-if="canMerge || curMerge" class="bt-bar tw:flex tw:items-center tw:gap-8 tw:mt-6" @mousedown.prevent>
      <button class="nb-edit tw:inline-flex tw:items-center tw:gap-6 tw:h-26 tw:py-0 tw:px-10 tw:text-[12px]" v-if="canMerge" @click="doMerge"><Icon name="layers" :size="13" />Объединить ячейки ({{ selCells }})</button>
      <button class="nb-edit tw:inline-flex tw:items-center tw:gap-6 tw:h-26 tw:py-0 tw:px-10 tw:text-[12px]" v-else-if="curMerge" @click="doUnmerge"><Icon name="layers" :size="13" />Разъединить</button>
      <span v-if="canMerge" class="hint tw:text-muted tw:text-[11.5px]">Esc — отменить выбор</span>
    </div>
    </template>
    <ContextMenu v-if="cellMenu" :x="cellMenu.x" :y="cellMenu.y" :items="cellItems" @close="cellMenu = undefined" />
    <TableMenu ref="menuRef" :table="t" @add-col="addCol" @del-col="(c) => delCols([c])" @add-row="addRow" @del-row="(r) => delRows([r])" @align="setAlign" @valign="setAlignV" @hide="hideCol" @sort="sortBy" @total="setTotal" @type="setType" @board="showBoard" />
    <TableOptionPick :anchor="pickAt" :options="edit && edit.r >= 0 ? selectOptions(t, edit.c) : []" :typed="edit && edit.r >= 0 ? (t.rows[edit.r]?.[edit.c] ?? '') : ''" @pick="pickOption" />
  </div>
</template>

<style scoped src="./BlockTable.css"></style>
