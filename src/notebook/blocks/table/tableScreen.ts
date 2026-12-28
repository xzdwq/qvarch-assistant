import { inject, provide, type ComputedRef, type InjectionKey, type Ref } from 'vue'
import type { TableModel } from './model'
import type { useColumnDrag } from './useColumnDrag'
import type { useColumnWidths } from './useColumnWidths'
import type { useTableEditing } from './useTableEditing'
import type { useTableSelection } from './useTableSelection'

/** What the parts of a table on screen share: the table as shown, typing in it, its columns' widths and dragging. */
export interface TableScreen {
  /** The table as it is shown (while columns are dragged — as it will be). */
  view: ComputedRef<TableModel>
  readonly: Readonly<Ref<boolean>>
  save: (now?: boolean) => void
  editing: ReturnType<typeof useTableEditing>
  selection: ReturnType<typeof useTableSelection>
  widths: ReturnType<typeof useColumnWidths>
  drag: ReturnType<typeof useColumnDrag>
  openMenu: (kind: 'col' | 'row', i: number, e: MouseEvent) => void
}
const KEY: InjectionKey<TableScreen> = Symbol('table-screen')
export const provideTableScreen = (s: TableScreen): void => provide(KEY, s)
export function useTableScreen(): TableScreen {
  const s = inject(KEY)
  if (!s) throw new Error('A part of a table outside its table')
  return s
}
