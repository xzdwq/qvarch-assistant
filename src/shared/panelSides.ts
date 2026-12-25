/**
 * Where a panel (or a split's second area) stands beside the main area: one set of sides for every «position» button
 * — the notes' side, the notes' split, the agent panel — each side with its icon, its name and its layout.
 */
export const PANEL_SIDES = ['left', 'right', 'top', 'bottom'] as const
export type PanelSide = (typeof PANEL_SIDES)[number]
/** The sides along the width only: a panel as tall as the window. */
export const ROW_SIDES = ['left', 'right'] as const satisfies readonly PanelSide[]
export type RowSide = (typeof ROW_SIDES)[number]

/**
 * Each side: its icon and name; the flex direction that puts the panel there when it is written after the main area;
 * how its size follows the pointer dragged along the axis (+1 — grows as the pointer goes right / down).
 */
export const PANEL_SIDE_LOOK: Record<PanelSide, { icon: string; label: string; flex: 'row' | 'row-reverse' | 'column' | 'column-reverse'; grow: 1 | -1 }> = {
  left: { icon: 'sidebar', label: 'Слева', flex: 'row-reverse', grow: 1 },
  right: { icon: 'panelRight', label: 'Справа', flex: 'row', grow: -1 },
  top: { icon: 'panelTop', label: 'Сверху', flex: 'column-reverse', grow: 1 },
  bottom: { icon: 'panelBottom', label: 'Снизу', flex: 'column', grow: -1 },
}

/** Laid out along the width (left, right) or the height (top, bottom). */
export const sideAxis = (s: PanelSide): 'row' | 'column' => (s === 'left' || s === 'right' ? 'row' : 'column')

/** A kept value read back as one of the sides allowed (anything else — the fallback). */
export const sideOr = <S extends PanelSide>(list: readonly S[], v: unknown, fallback: S): S => ((list as readonly unknown[]).includes(v) ? (v as S) : fallback)

/**
 * Of two areas split at `splitAt` (the second one stands there), the one whose top edge reaches the window's `edge`
 * (its tab row holds the buttons of that corner); one area — it.
 */
export function areaAtTopEdge(edge: RowSide, areas: number, splitAt: PanelSide): 0 | 1 {
  if (areas < 2) return 0
  if (sideAxis(splitAt) === 'column') return splitAt === 'top' ? 1 : 0
  return edge === splitAt ? 1 : 0
}

/**
 * Which bottom corners of the window's block an area reaches (its own frame is rounded there as the block is): of one
 * or two areas split at `splitAt`, with a side panel at `panel` (none — hidden) as tall as the block.
 */
export function bottomCornersOf(area: number, areas: number, splitAt: PanelSide, panel: RowSide | undefined): Record<RowSide, boolean> {
  const reaches = (edge: RowSide): boolean => {
    if (panel === edge) return false
    if (areas < 2) return true
    // one over the other: the lower one reaches both corners
    if (sideAxis(splitAt) === 'column') return area === (splitAt === 'bottom' ? 1 : 0)
    return area === (edge === splitAt ? 1 : 0)
  }
  return { left: reaches('left'), right: reaches('right') }
}
