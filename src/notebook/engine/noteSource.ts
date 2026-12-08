/**
 * The notebook's notes as a run may need another one (a «Значения заметки» block): their paths, a note's text as the
 * editor holds it, its earlier results loaded. The window registers it; without it (tests, no window) — none.
 */
export interface NoteSource {
  /** Every note's path in the vault («folder/Name.md»). */
  files(): readonly string[]
  /** A note's text (typed, not saved yet — too). */
  text(path: string): Promise<string>
  /** A note's earlier results read (its values, its runs). */
  loadRuns(path: string): Promise<void>
}

let source: NoteSource | undefined
export const setNoteSource = (s: NoteSource | undefined): void => void (source = s)
export const noteSource = (): NoteSource | undefined => source
