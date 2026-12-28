import { nextTick, ref, type Ref } from 'vue'
import { isFieldHeld } from '../../editor/fieldInsert'
import { addColumn, insertRowAt, isStampColumn, removeColumns, removeRows, setColumnTotal, setVAlign, sortRowsBy, toggleHidden, writeCell, type Align, type TableModel, type TotalKind, type VAlign } from './model'

/**
 * Typing in the table: only the cell being typed in is a field — the others are their text (a table of hundreds of
 * cells stays light). Tab — the next cell, Enter — the one below (a new row at the end), ↑ / ↓ across lines and out
 * of the table, Esc — out. And what changes its shape: rows, columns, alignment, order, totals.
 */
export function useTableEditing(t: Ref<TableModel>, save: (now?: boolean) => void, root: Ref<HTMLElement | undefined>, exit: (dir: 1 | -1) => void, readonly: Readonly<Ref<boolean>>) {
  const cols = () => t.value.head.length
  const cellEl = (r: number, c: number): HTMLTextAreaElement | null => root.value?.querySelector(`[data-rc="${r}:${c}"]`) ?? null

  const edit = ref<{ r: number; c: number }>()
  const isEdit = (r: number, c: number) => edit.value?.r === r && edit.value.c === c
  function leaveCell(r: number, c: number): void {
    save(true)
    if (isEdit(r, c)) edit.value = undefined
  }
  /** The cell's field lost the focus: left — unless a picker beside it took it (an emoji, a currency for the cell). */
  function blurCell(e: FocusEvent, r: number, c: number): void {
    if (!isFieldHeld(e.target)) leaveCell(r, c)
  }
  /** The cell becomes a field, the caret at `at` (a click's place; none — its end). Row -1 — the head. */
  async function focusCell(r: number, c: number, at?: number): Promise<void> {
    // (the dates a row keeps of itself are not typed)
    if (readonly.value || (r >= 0 && isStampColumn(t.value, c))) return
    edit.value = { r, c }
    await nextTick()
    const el = cellEl(r, c)
    if (!el) return
    el.focus()
    const p = Math.min(at ?? el.value.length, el.value.length)
    el.setSelectionRange(p, p)
  }
  function onKey(e: KeyboardEvent, r: number, c: number): void {
    const el = e.target as HTMLTextAreaElement
    const rows = t.value.rows.length
    switch (e.key) {
      case 'Tab': {
        e.preventDefault()
        const step = e.shiftKey ? -1 : 1
        let nr = r
        let nc = c
        do {
          nc += step
          if (nc >= cols()) ((nc = 0), nr++)
          if (nc < 0) ((nc = cols() - 1), nr--)
        } while (nr >= 0 && nr <= rows && isStampColumn(t.value, nc))
        // (past the row after the last one — nothing there is typed: only the dates of rows)
        if (nr < -1 || nr > rows) return
        if (nr === rows) addRow(rows)
        void focusCell(nr, nc)
        break
      }
      case 'Enter':
        if (e.shiftKey) return
        e.preventDefault()
        if (r === rows - 1 || (r === -1 && !rows)) addRow(rows)
        void focusCell(r + 1, c)
        break
      // arrows leave the cell only from its first / last line
      case 'ArrowUp':
        if (el.value.slice(0, el.selectionStart).includes('\n')) return
        e.preventDefault()
        if (r === -1) exit(-1)
        else void focusCell(r - 1, c)
        break
      case 'ArrowDown':
        if (el.value.slice(el.selectionEnd).includes('\n')) return
        e.preventDefault()
        if (r === rows - 1) exit(1)
        else void focusCell(r + 1, c)
        break
      case 'Escape':
        e.preventDefault()
        exit(1)
        break
    }
  }
  function setCell(r: number, c: number, v: string): void {
    writeCell(t.value, r, c, v)
    save()
  }

  // ---------- the table's shape ----------
  function addRow(at: number): void {
    insertRowAt(t.value, at)
    save(true)
  }
  function delRows(rows: readonly number[]): void {
    edit.value = undefined
    removeRows(t.value, rows)
    save(true)
  }
  /** `beside` — the column it is put next to: it joins its group. */
  function addCol(at: number, beside: number): void {
    addColumn(t.value, at, beside)
    save(true)
  }
  function delCols(cols: readonly number[]): void {
    edit.value = undefined
    if (removeColumns(t.value, cols)) save(true)
  }
  /** The total under a column set (the same one again — taken away). */
  function setTotal(c: number, kind: TotalKind | undefined): void {
    setColumnTotal(t.value, c, kind)
    save(true)
  }
  function setAlign(c: number, a: Align): void {
    t.value.align[c] = a
    save(true)
  }
  function setAlignV(c: number, v: VAlign): void {
    setVAlign(t.value, c, v)
    save(true)
  }
  /** The column's cells shown as dots, or as they are again. */
  function hideCol(c: number): void {
    toggleHidden(t.value, c)
    save(true)
  }
  function sortBy(c: number, dir: 1 | -1): void {
    sortRowsBy(t.value, c, dir)
    save(true)
  }
  return { edit, isEdit, leaveCell, blurCell, focusCell, onKey, setCell, addRow, delRows, addCol, delCols, setTotal, setAlign, setAlignV, hideCol, sortBy }
}
