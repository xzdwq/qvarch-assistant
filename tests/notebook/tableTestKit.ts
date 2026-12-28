import { pasteGrid } from '../../src/notebook/blocks/table/modelImport'
import type { TableModel } from '../../src/notebook/blocks/table/model'

export * from '../../src/notebook/blocks/table/model'
export { importGrid, isBlankTable } from '../../src/notebook/blocks/table/modelImport'
/** Plain rows pasted from a cell. */
export const pasteGridInto = (t: TableModel, rows: string[][], at: { r: number; c: number }): void => pasteGrid(t, { rows, merges: [] }, at)
