import { Facet } from '@codemirror/state'
import type { EditorView } from '@codemirror/view'

/** The note is in the reading mode: shown as it reads, nothing of it edited (what the mode does — reading.ts). */
export const readingMode = Facet.define<boolean, boolean>({ combine: (on) => on.some(Boolean) })
export const isReading = (view: EditorView): boolean => view.state.facet(readingMode)
