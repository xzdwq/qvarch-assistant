import type { TabFlow } from './tabDrop'

/** Where the tabs stand: in a row over the page, or in a column at its left / right. */
export const TABS_PLACES = ['top', 'left', 'right'] as const
export type TabsPlace = (typeof TABS_PLACES)[number]
export const isTabsPlace = (v: unknown): v is TabsPlace => (TABS_PLACES as readonly unknown[]).includes(v)
/** Each place in the menu, and how the tabs go there. */
export const TABS_PLACE_INFO: Record<TabsPlace, { label: string; flow: TabFlow }> = {
  top: { label: 'Вкладки сверху', flow: 'row' },
  left: { label: 'Вкладки слева', flow: 'column' },
  right: { label: 'Вкладки справа', flow: 'column' },
}

/** The column's width, px: its bounds, the first one, and where it is too narrow for titles (icons alone). */
export const TAB_COLUMN = { min: 48, max: 480, first: 220, icons: 110 } as const
/** A column's width within its bounds (not a number — the first one). */
export const clampTabColumn = (w: unknown): number => (typeof w === 'number' && Number.isFinite(w) ? Math.min(TAB_COLUMN.max, Math.max(TAB_COLUMN.min, Math.round(w))) : TAB_COLUMN.first)
/** The column shows icons alone. */
export const iconsOnly = (w: number): boolean => w < TAB_COLUMN.icons
