import { takeImages } from '@nb/workspace/noteMedia'
import type { Pane } from '@nb/workspace/paneLayout'
import { NoteEditors } from './noteEditors'

/** Pictures into a note by the button (a file picker); a paste / a drop is the editor's own. */
export function useImagePicker(say: (t: string) => void, editors: NoteEditors) {
  /** The hidden file field (set by the screen). */
  let input: HTMLInputElement | null = null
  const setImageInput = (el: unknown) => (input = (el as HTMLInputElement | null) ?? null)
  /** The pane the pictures go to, and its note. */
  let target: { pane: Pane; path: string } | undefined
  function pickImages(p: Pane): void {
    target = p.active ? { pane: p, path: p.active } : undefined
    if (!input) return
    input.value = ''
    input.click()
  }
  async function onImagesPicked(): Promise<void> {
    const files = [...(input?.files ?? [])]
    const to = target
    target = undefined
    if (!files.length || !to) return
    const rels = await takeImages({ files }, to.path, say)
    // (another note may be shown there by now)
    editors.get(NoteEditors.key(to.pane, to.path))?.insertImages(rels)
  }
  return { setImageInput, pickImages, onImagesPicked }
}
