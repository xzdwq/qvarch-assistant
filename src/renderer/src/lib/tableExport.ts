import type { MenuItem } from '../components/MenuButton.vue'
import { tsvCell } from '@shared/gridRange'
import { isTableLink, type RowsColumn, type TableFileFormat } from '@shared/tableData'
import { rowsExportItems } from './grid'

/** A table a screen exports: its file's name (without the extension), its columns and rows. */
export interface ExportTable {
  name: string
  columns: RowsColumn[]
  rows: unknown[][]
}

/** A cell as copied: a link — its text, a number — with a decimal comma (Excel in Russian pastes it as a number). */
const copyCell = (v: unknown): string => tsvCell(v === null || v === undefined ? '' : isTableLink(v) ? v.text : typeof v === 'number' ? String(v).replace('.', ',') : String(v))

/**
 * The export menu of a screen's table (the analytics, the list): copied for Excel, saved as Excel (links — clickable)
 * or as CSV the way Excel in Russian opens it («;», decimal commas). `done` — the file saved (its path).
 */
export function tableExportItems(make: () => ExportTable, done?: (file: string) => void): MenuItem[] {
  const copy = () => {
    const t = make()
    return navigator.clipboard.writeText([t.columns.map((c) => tsvCell(c.name)).join('\t'), ...t.rows.map((r) => r.map(copyCell).join('\t'))].join('\n'))
  }
  const save = async (format: TableFileFormat) => {
    const t = make()
    // (plain data across the bridge: no proxies of the screen's state)
    const file = await window.qa.tableFile('exportRows', { format, name: t.name, columns: JSON.parse(JSON.stringify(t.columns)), rows: JSON.parse(JSON.stringify(t.rows)), csv: 'semicolon' })
    if (file) done?.(file)
  }
  return rowsExportItems(copy, save)
}
