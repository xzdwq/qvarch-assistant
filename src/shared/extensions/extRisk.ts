import type { ToolRisk } from '../agent/toolPolicy'
import { ALL_SITES, type BrowserExtension } from './model'

/**
 * How risky an agent's save of an extension is. Page CSS / JS stays on its sites' pages — a plain write. Risky (asks
 * the person): background code new or changed (its own process that sees and may change traffic), strict turned on
 * (its sites' requests blocked while the background is down), a background's reach widened to every site, or an area
 * of the app opened to it.
 */
export function extPutRisk(patch: Partial<BrowserExtension>, before?: BrowserExtension): ToolRisk {
  const bgBefore = before?.background.trim() ?? ''
  const bgAfter = patch.background === undefined ? bgBefore : String(patch.background).trim()
  if (bgAfter && bgAfter !== bgBefore) return 'risky'
  if (patch.strict === true && !before?.strict) return 'risky'
  if (Array.isArray(patch.access) && patch.access.some((a) => !before?.access.includes(a))) return 'risky'
  const everySite = (s?: readonly string[]) => !!s?.includes(ALL_SITES)
  if (bgAfter && Array.isArray(patch.sites) && everySite(patch.sites) && !everySite(before?.sites)) return 'risky'
  return 'write'
}
