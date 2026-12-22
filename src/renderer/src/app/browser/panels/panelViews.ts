import type { PanelMode } from '@shared/browser/sidePanel'
import type { PanelView } from './panelView'

/** The panels' screens, found by the build (`panels/<id>/view.ts`; every panel has one — the tests check it). */
const FOUND = import.meta.glob<PanelView>('./*/view.ts', { eager: true, import: 'view' })
const BY_ID = new Map(Object.entries(FOUND).map(([file, v]) => [file.split('/')[1], v]))

/** A panel's screen. */
export function panelViewOf(id: PanelMode): PanelView {
  const v = BY_ID.get(id)
  if (!v) throw new Error(`Панель «${id}» без экрана (panels/${id}/view.ts)`)
  return v
}
