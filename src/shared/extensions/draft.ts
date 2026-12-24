import { sameData } from '../sameData'
import type { BrowserExtension } from './model'

/** An extension being edited: what is typed, and the saved one it was last brought in step with. */
export interface ExtensionDraft {
  draft: BrowserExtension
  base: BrowserExtension
}

const copy = <T>(x: T): T => JSON.parse(JSON.stringify(x)) as T

export const newDraft = (saved: BrowserExtension): ExtensionDraft => ({ draft: copy(saved), base: copy(saved) })

/**
 * A newer saved extension taken into its draft (saved here, changed elsewhere — by the AI, on the bar): each part not
 * touched since `base` becomes the saved one's, each part typed in stays as typed.
 */
export function rebaseDraft(d: ExtensionDraft, saved: BrowserExtension, base: BrowserExtension = d.base): void {
  const draft = d.draft as unknown as Record<string, unknown>
  const was = base as unknown as Record<string, unknown>
  const next = copy(saved) as unknown as Record<string, unknown>
  for (const k of Object.keys(next)) if (sameData(draft[k], was[k]) && !sameData(draft[k], next[k])) draft[k] = next[k]
  d.base = copy(saved)
}

/** Something typed is not saved (the buttons' places and folding change at once on the bar: not the draft's). */
export function draftDirty(d: ExtensionDraft | undefined, saved: BrowserExtension | undefined): boolean {
  const own = (x: BrowserExtension) => ({ ...x, places: {}, folded: false })
  return !!d && !!saved && !sameData(own(d.draft), own(saved))
}
