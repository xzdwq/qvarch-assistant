import type { AppContextSnapshot, AreaSnapshot } from '@shared/agent/appContext'
import type { AppSection } from '@shared/appSections'
import { focusedArea, split } from '../appSplit'
import { curPane } from '@nb/workspace/paneLayout'
import { isViewTab } from '@nb/workspace/viewTabs'
import { view } from '../views'
import { isAppSection, sectionOf } from '../../app/sectionModules'
import { viewOf } from '../../app/sectionViews'

/** A section as the agent is told of it: its name and what is open there — its module says (nothing asked of main). */
function areaNow(id: AppSection): AreaSnapshot {
  const open = viewOf(id).open?.()
  return { section: id, label: sectionOf(id).label, ...(open ? { open } : {}) }
}

/** Where the person is now: the main area's section; the window split — the split's one too, and the area worked in. */
export function snapshotNow(): AppContextSnapshot {
  const main = areaNow(view.value)
  const s = split.section
  if (!s || !isAppSection(s) || s === view.value) return main
  return { ...main, split: areaNow(s), ...(focusedArea.value === 'split' ? { at: 'split' as const } : {}) }
}
/** The section the person works in now (of a split window — the area last worked in). */
export function sectionNow(): AppSection {
  const s = split.section
  return s && isAppSection(s) && s !== view.value && focusedArea.value === 'split' ? s : view.value
}
/** The note open in the notebook now (none — none open, or a view: the graph, a document of the safe). */
export const openNotePath = (): string | undefined => {
  const path = curPane()?.active
  return isViewTab(path) ? undefined : path
}
