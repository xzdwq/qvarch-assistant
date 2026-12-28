import { computed, onBeforeUnmount, ref, type Ref } from 'vue'
import type { MenuItem } from '@renderer/components/MenuButton.vue'
import { rangeBounds, rangeHas, rangeSize, type CellRange } from '@shared/gridRange'
import { linkAddress } from '@shared/notebook/linkActions'
import { menuWord, wordAt } from '@shared/wordAt'
import { cellAt, clearRange, groupColumns, isHiddenCell, isStampColumn, mergeAt, mergeCells, rangeText, touchedBy, unmergeCell, type TableModel } from './model'
import { cellCaret } from './modelCaret'

/** What the selection needs of the cells being typed in, and of the table's shape. */
interface CellFocus {
  isEdit: (r: number, c: number) => boolean
  /** `at` — the caret's place in the text (none — its end). */
  focusCell: (r: number, c: number, at?: number) => Promise<void>
  delRows: (rows: readonly number[]) => void
  delCols: (cols: readonly number[]) => void
}

/** The place in an element's shown text a point is at (none — the point is not over its text). */
function shownOffset(el: HTMLElement, x: number, y: number): number | undefined {
  const pos = document.caretPositionFromPoint?.(x, y)
  const node = pos?.offsetNode
  if (!pos || !node || !el.contains(node)) return undefined
  const range = document.createRange()
  range.setStart(el, 0)
  range.setEnd(node, pos.offset)
  return range.toString().length
}

/**
 * Cells chosen — dragged over, or Shift+click from the cell typed in last: merged (a merged cell typed in —
 * unmerged), copied as Excel takes them (Ctrl+C, the right-click menu), emptied, their rows / columns deleted. Esc or a
 * click elsewhere — none.
 */
export function useTableSelection(t: Ref<TableModel>, save: (now?: boolean) => void, root: Ref<HTMLElement | undefined>, cells: CellFocus, readonly: Readonly<Ref<boolean>>) {
  const sel = ref<CellRange>()
  let downAt: { r: number; c: number; caret?: number } | undefined
  /** The cell typed in last — Shift+click chooses from it. */
  let lastCell: { r: number; c: number } | undefined
  const inSel = (r: number, c: number) => rangeHas(sel.value, r, c)
  const selCells = computed(() => rangeSize(sel.value))
  const blurField = () => (document.activeElement as HTMLElement | null)?.blur()

  function cellDown(e: PointerEvent, r: number, c: number): void {
    // (a note only read: its text is selected as any other)
    if (e.button !== 0 || readonly.value) return
    // Ctrl+click on a link in the cell: the link's click opens it (the cell is not edited)
    if ((e.ctrlKey || e.metaKey) && (e.target as HTMLElement).closest('a')) return
    if (e.shiftKey && lastCell && lastCell.r >= 0) {
      e.preventDefault()
      sel.value = { r0: lastCell.r, c0: lastCell.c, r1: r, c1: c }
      blurField()
      return
    }
    sel.value = undefined
    downAt = { r, c, caret: caretAt(e, r, c) }
    window.addEventListener('pointerup', cellUp, { once: true })
  }
  /** Where in the cell's text the press was (its shown text's place mapped to the text; none — not over the text). */
  function caretAt(e: PointerEvent, r: number, c: number): number | undefined {
    const shownEl = (e.currentTarget as HTMLElement | null)?.querySelector<HTMLElement>('.cv')
    const at = shownEl && !cells.isEdit(r, c) ? shownOffset(shownEl, e.clientX, e.clientY) : undefined
    return at === undefined ? undefined : cellCaret(t.value.rows[r]?.[c] ?? '', shownEl!.textContent ?? '', at)
  }
  function cellEnter(r: number, c: number): void {
    if (!downAt || (downAt.r === r && downAt.c === c && !sel.value)) return
    sel.value = { r0: downAt.r, c0: downAt.c, r1: r, c1: c }
    blurField()
    getSelection()?.removeAllRanges()
  }
  function cellUp(): void {
    const at = downAt
    downAt = undefined
    // a click (no cells dragged over): the cell is typed in — unless it already is (the caret goes where clicked)
    if (at && !sel.value && !cells.isEdit(at.r, at.c)) void cells.focusCell(at.r, at.c, at.caret)
  }

  function doMerge(): void {
    const x = sel.value
    if (!x) return
    mergeCells(t.value, x.r0, x.c0, x.r1, x.c1)
    sel.value = undefined
    save(true)
    const b = rangeBounds(x)
    void cells.focusCell(b.top, b.left)
  }
  /** The chosen columns under a common head. */
  function groupCols(from: number, to: number): void {
    groupColumns(t.value, from, to, 'Группа')
    sel.value = undefined
    save(true)
  }
  /** Can the chosen cells be merged (a row's own dates — never)? */
  const canMerge = computed(() => {
    const x = sel.value
    return selCells.value > 1 && !!x && !touchedBy(t.value, x).cols.some((c) => isStampColumn(t.value, c))
  })
  /** The merged cell being typed in (its button «Разъединить»). */
  const curMerge = ref<{ r: number; c: number }>()
  function doUnmerge(): void {
    if (!curMerge.value) return
    unmergeCell(t.value, curMerge.value.r, curMerge.value.c)
    curMerge.value = undefined
    save(true)
  }
  /** A cell typed in: Shift+click chooses from it; a merged one offers «Разъединить». */
  function onFocusCell(r: number, c: number): void {
    lastCell = { r, c }
    curMerge.value = r >= 0 && mergeAt(t.value, r, c) ? { r, c } : undefined
  }
  const copy = (text: string) => navigator.clipboard.writeText(text)
  const copySel = () => copy(rangeText(t.value, sel.value!))

  /** The right-click menu: of the chosen cells clicked on, else of the one cell (row -1 — the head's). */
  const cellMenu = ref<{ x: number; y: number; range: CellRange; link?: string; word?: string }>()
  function onCellMenu(e: MouseEvent, r: number, c: number): void {
    const target = e.target as HTMLElement
    // (typed in — the text's own menu; a note only read, its text selected — that text's)
    if (target.closest('textarea') || (readonly.value && getSelection()?.toString().trim())) return
    e.preventDefault()
    const many = selCells.value > 1 && inSel(r, c)
    if (!many) sel.value = r < 0 ? undefined : { r0: r, c0: c, r1: r, c1: c }
    const address = target.closest('a')?.getAttribute('href') ?? ''
    cellMenu.value = {
      x: e.clientX,
      y: e.clientY,
      range: many ? { ...sel.value! } : { r0: r, c0: c, r1: r, c1: c },
      link: !many && /^(https?|mailto):/i.test(address) ? linkAddress(address) : undefined,
      word: many || isHiddenCell(t.value, r, c) ? undefined : wordUnder(e),
    }
  }
  /** The word of the cell's shown text under the mouse. */
  function wordUnder(e: MouseEvent): string | undefined {
    const shownEl = (e.currentTarget as HTMLElement).querySelector<HTMLElement>('.cv')
    const at = shownEl ? shownOffset(shownEl, e.clientX, e.clientY) : undefined
    return at === undefined ? undefined : wordAt(shownEl!.textContent ?? '', at)
  }
  const cellItems = computed<MenuItem[]>(() => {
    const m = cellMenu.value
    if (!m) return []
    const { range, link, word } = m
    const count = rangeSize(range)
    const { r0: r, c0: c } = range
    const text = count > 1 ? rangeText(t.value, range) : cellAt(t.value, r, c)
    const { rows, cols } = touchedBy(t.value, range)
    const items: MenuItem[] = [
      ...(link ? [{ label: 'Копировать адрес', icon: 'link', title: link, run: () => copy(link) }] : []),
      ...(word && word !== text.trim() && word !== link ? [{ label: `Копировать «${menuWord(word)}»`, icon: 'copy', run: () => copy(word) }] : []),
      count > 1
        ? { label: `Копировать (${count})`, icon: 'copy', title: 'Ctrl+C — в Excel вставляется по столбцам', run: () => copy(text) }
        : { label: 'Копировать ячейку', icon: 'copy', disabled: !text.trim(), run: () => copy(text) },
    ]
    if (readonly.value) return items
    const allCols = cols.length >= t.value.head.length
    const own = cols.some((c) => isStampColumn(t.value, c))
    const together = cols.length > 1 && cols.at(-1)! - cols[0] === cols.length - 1
    return [
      ...items,
      ...(count > 1 && r >= 0 && !own ? [{ label: 'Объединить', icon: 'layers', run: doMerge }] : []),
      ...(together ? [{ label: `Столбцы — в группу (${cols.length})`, icon: 'columns', title: 'Общий заголовок над этими столбцами', run: () => groupCols(cols[0], cols.at(-1)!) }] : []),
      ...(count === 1 && r >= 0 && mergeAt(t.value, r, c) ? [{ label: 'Разъединить', icon: 'layers', run: () => ((curMerge.value = { r, c }), doUnmerge()) }] : []),
      { label: 'Очистить', icon: 'eraser', title: 'Значения ячеек — пустые', run: () => (clearRange(t.value, range), save(true)) },
      ...(rows.length ? [{ label: rows.length > 1 ? `Удалить строки (${rows.length})` : 'Удалить строку', icon: 'trash', separated: true, run: () => ((sel.value = undefined), cells.delRows(rows)) }] : []),
      {
        label: cols.length > 1 ? `Удалить столбцы (${cols.length})` : 'Удалить столбец',
        icon: 'trash',
        separated: !rows.length,
        disabled: allCols,
        title: allCols ? 'В таблице должен остаться хотя бы один столбец' : undefined,
        run: () => ((sel.value = undefined), cells.delCols(cols)),
      },
    ]
  })

  const onEsc = (e: KeyboardEvent) => {
    if (e.key === 'Escape' && sel.value) sel.value = undefined
    // Ctrl+C over chosen cells: their values copied
    else if ((e.ctrlKey || e.metaKey) && e.code === 'KeyC' && sel.value && !(document.activeElement instanceof HTMLTextAreaElement)) {
      e.preventDefault()
      void copySel()
    }
  }
  const onAway = (e: PointerEvent) => {
    // (the chosen cells' own menu is not «elsewhere»)
    if (!root.value?.contains(e.target as Node) && !(e.target as Element).closest?.('.cx-menu')) {
      sel.value = undefined
      curMerge.value = undefined
    }
  }
  window.addEventListener('keydown', onEsc)
  window.addEventListener('pointerdown', onAway, true)
  onBeforeUnmount(() => {
    window.removeEventListener('keydown', onEsc)
    window.removeEventListener('pointerdown', onAway, true)
  })
  return { sel, inSel, selCells, canMerge, cellDown, cellEnter, doMerge, curMerge, doUnmerge, onFocusCell, cellMenu, onCellMenu, cellItems }
}
