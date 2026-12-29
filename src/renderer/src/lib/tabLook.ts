/**
 * How a tab looks — one look per kind of tab, the same on every screen (`on` — the open one; the screen keeps its
 * tab's size and spacing). The open tab must stand apart at a glance: a document's tab is lifted out of its row, a
 * view's tab is underlined, a switch's segment is filled.
 */

/**
 * A document's tab (notes, pages, terminals, a block's pages): the open one brighter than its row, an accent line on
 * top — the tab's own top edge, so it bends with a round corner. Only the row's outer corners are round (the first
 * tab's top left, the last's top right — as the area around it).
 */
export const DOC_TAB =
  "tw:relative tw:rounded-none tw:first:rounded-tl-(--doc-tab-corner) tw:last:rounded-tr-(--doc-tab-corner) tw:text-muted tw:hover:not-[&.on]:bg-wash/5 tw:hover:not-[&.on]:text-text tw:[&.on]:bg-(--doc-tab-on-bg) tw:[&.on]:text-text-hi tw:[&.on]:before:content-[''] tw:[&.on]:before:absolute tw:[&.on]:before:inset-0 tw:[&.on]:before:rounded-[inherit] tw:[&.on]:before:border-t-2 tw:[&.on]:before:border-t-(--doc-tab-on-edge) tw:[&.on]:before:pointer-events-none"

/** A document's tab in a column: the open one lifted out of it and outlined with the accent's line. */
export const COLUMN_TAB =
  "tw:relative tw:rounded-r2 tw:text-muted tw:hover:not-[&.on]:bg-wash/5 tw:hover:not-[&.on]:text-text tw:[&.on]:bg-(--doc-tab-on-bg) tw:[&.on]:text-text-hi tw:[&.on]:before:content-[''] tw:[&.on]:before:absolute tw:[&.on]:before:inset-0 tw:[&.on]:before:rounded-[inherit] tw:[&.on]:before:border tw:[&.on]:before:border-(--doc-tab-on-edge) tw:[&.on]:before:pointer-events-none"

/** A view's tab (the parts of one screen): the open one in the accent's colour, underlined with it. */
export const VIEW_TAB = 'tw:text-muted tw:hover:not-[&.on]:text-text tw:[&.on]:text-accent-fg tw:[&.on]:[box-shadow:var(--shadow-underline)]'

/** A segment of a switch (a few modes side by side): the open one filled with the accent's tint. */
export const SEG_TAB = 'tw:text-muted tw:hover:not-[&.on]:text-text tw:[&.on]:bg-accent-soft tw:[&.on]:text-accent-fg'
