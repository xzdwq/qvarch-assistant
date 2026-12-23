import type { AppContextSnapshot } from '@shared/agent/appContext'
import { isAppSection } from '../../app/sectionModules'
import { openPlace } from '../views'
import { viewOf } from '../../app/sectionViews'
import { snapshotNow } from './appContextSources'

/** What to open in the section an agent goes to (its fields — the section's module says them: `opens`). */
export type NavTarget = Readonly<Record<string, string | undefined>>

/**
 * The window shown at a section (and what is asked opened there) for an agent — as the section's module goes there
 * (none said — the section shown as it is): inside the window only — it is not brought to the front, the keyboard is
 * not taken from where the person is. Where it is then.
 */
export async function navigateTo(section: string, target: NavTarget = {}): Promise<AppContextSnapshot> {
  if (!isAppSection(section)) throw new Error(`Нет раздела «${section}»`)
  const go = viewOf(section).go
  await (go ? go(target) : openPlace(section))
  return snapshotNow()
}
