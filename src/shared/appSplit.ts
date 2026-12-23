import { PANEL_SIDES, type PanelSide } from './panelSides'

/**
 * The main window's split: one section of the bar shown in an area of its own beside the main one (never twice — it
 * moves there; the main area shows another section). Where the area stands, how much of the window it takes.
 */

/** Where the split's area stands against the main one: any side of the panels' common set. */
export const SPLIT_SIDES = PANEL_SIDES
export type SplitSide = PanelSide
export const isSplitSide = (s: unknown): s is SplitSide => (SPLIT_SIDES as readonly unknown[]).includes(s)
/** The share of the window the split's area takes: its bounds and the start. */
export const SPLIT_SIZE = { min: 0.2, max: 0.8, start: 0.4 } as const

/** The split as kept: the section in it (none — no split), its side and share. */
export interface SplitLayout {
  section: string | null
  side: SplitSide
  size: number
}
export const NO_SPLIT: SplitLayout = { section: null, side: 'left', size: SPLIT_SIZE.start }

const clampSize = (n: number) => Math.min(SPLIT_SIZE.max, Math.max(SPLIT_SIZE.min, n))

/** A kept split as read (anything): what of it makes sense, the rest — the defaults. */
export function cleanSplit(raw: unknown): SplitLayout {
  const r = (raw ?? {}) as Record<string, unknown>
  return {
    section: typeof r.section === 'string' && r.section ? r.section : null,
    side: isSplitSide(r.side) ? r.side : NO_SPLIT.side,
    size: typeof r.size === 'number' && Number.isFinite(r.size) ? clampSize(r.size) : NO_SPLIT.size,
  }
}

/** The split's area across the window (left / right) or along it (top / bottom). */
export const splitAcross = (side: SplitSide): boolean => side === 'left' || side === 'right'

/** The split's share with its edge dragged to a point (`box` — the box both areas share). */
export function splitSizeAt(side: SplitSide, box: { left: number; top: number; width: number; height: number }, at: { x: number; y: number }): number {
  const share: Record<SplitSide, () => number> = {
    left: () => (at.x - box.left) / box.width,
    right: () => (box.left + box.width - at.x) / box.width,
    top: () => (at.y - box.top) / box.height,
    bottom: () => (box.top + box.height - at.y) / box.height,
  }
  const n = share[side]()
  return clampSize(Number.isFinite(n) ? n : SPLIT_SIZE.start)
}

/**
 * What the main area shows when its section goes into the split: the one shown before it (when it may be shown
 * there), else the first of the bar that is not the split's. `candidates` — the bar's sections in order.
 */
export function mainAfterSplit(split: string, before: string | undefined, candidates: readonly string[]): string | undefined {
  if (before && before !== split && (before === 'settings' || candidates.includes(before))) return before
  return candidates.find((id) => id !== split)
}
