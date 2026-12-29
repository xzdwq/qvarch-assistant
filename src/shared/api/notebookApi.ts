import type { DocAi } from '../agent/docAi'
import type { CronJob, CronRun } from '../cronJobs'
import type { LinkCardData } from '../notebook/linkCards'
import type { ExportFormat } from '../notebook/noteExport'
import type { VaultEntryKind, VaultHit, VaultNode } from '../vault'
import type { NotebookGraph, RelatedNote } from '../notebook/graph'

/** The notebook (Markdown files): notes, their media and metadata, export / import, notes run on a schedule. */
export interface QaNotebookApi {
  vaultTree(): Promise<VaultNode[]>
  vaultRead(path: string): Promise<string>
  vaultWrite(path: string, text: string): Promise<void>
  /** An edited note saved over the text it was made from; the file has another one — not written, that text returned. */
  vaultSave(path: string, text: string, was: string): Promise<string | undefined>
  /** A new note / folder with a free name in `dir`; its path. */
  vaultCreate(dir: string, kind: VaultEntryKind, name?: string, text?: string): Promise<string>
  /** Rename / move; the new path. */
  vaultMove(from: string, toDir: string, name?: string): Promise<string>
  /** To the recycle bin. */
  vaultDelete(path: string): Promise<void>
  vaultSearch(q: string): Promise<VaultHit[]>
  /** The notes that have this text as it is (a block's mark: a chat's room, a feed). */
  vaultNotesWith(needle: string): Promise<string[]>
  /** «Связи»: the notes linking to this one, and the related ones with why (the notebook's graph). */
  vaultRelated(path: string): Promise<{ backlinks: string[]; related: RelatedNote[] }>
  /** Every tag of the notes with how many have it. */
  vaultTags(): Promise<Array<{ name: string; label: string; count: number }>>
  /** The notes tagged so (`#a` — `#a/b` too). */
  vaultTagged(tag: string): Promise<string[]>
  /** The whole notebook as a graph to draw: its notes, what they share, their links. */
  vaultGraph(): Promise<NotebookGraph>
  /** The lines AI agents wrote in a personal note (line hash → the agent's name). */
  vaultAgentLines(path: string): Promise<Record<string, string>>
  vaultSetAgentLines(path: string, lines: Record<string, string>): Promise<void>
  /** The AI's memory and journal of a personal note (a shared one keeps its own in its document). */
  vaultDocAi(path: string): Promise<DocAi>
  vaultSetDocAi(path: string, ai: DocAi): Promise<void>
  /** A note's metadata cleared: its runs (results, files), the AI's memory and journal, its agents' lines. */
  vaultClearMeta(path: string): Promise<void>
  /** The events mentioned in the notes: event id → the notes' paths. */
  eventMentions(): Promise<Record<string, string[]>>
  /** A recording for a note; its vault path (.audio/…). */
  vaultSaveAudio(audio: Uint8Array): Promise<string>
  vaultReadAudio(path: string): Promise<Uint8Array>
  /** WAV 16 kHz → text (the local recognizer). */
  vaultTranscribe(wav: Uint8Array, key?: string): Promise<string>
  /** Stops a recording's transcription (running or waiting) — its recording was deleted. */
  vaultTranscribeCancel(key: string): void
  vaultReveal(path: string): void
  /** A note's / folder's full path on the computer put on the clipboard (the path). */
  vaultCopyPath(path: string): Promise<string>
  /** A colour mark of a note / folder (undefined — none). */
  vaultSetColor(path: string, color?: string): Promise<void>
  /** An emoji mark of a note / board / folder (undefined — none). */
  vaultSetEmoji(path: string, emoji?: string): Promise<void>
  /** Links a note with a board (b undefined — unlinks). */
  vaultPair(a: string, b?: string): Promise<void>
  /** Deletes a recording from the disk if no note embeds it any more; true if deleted. */
  vaultDeleteAudio(path: string): Promise<boolean>
  vaultRestoreAudio(path: string, audio: Uint8Array): Promise<void>
  /** A picture for a note / a board (its type by its bytes); its vault path (.images/…). */
  vaultSaveImage(bytes: Uint8Array): Promise<string>
  vaultReadImage(path: string): Promise<Uint8Array>
  /** Deletes a picture from the disk if no note / board has it any more; true if deleted. */
  vaultDeleteImage(path: string): Promise<boolean>
  vaultRestoreImage(path: string, bytes: Uint8Array): Promise<void>
  /** The clipboard's picture: its signature ('' — none); saved into the vault when asked. */
  vaultClipImage(save: boolean): Promise<{ sig: string; rel?: string }>
  /** A picture by its address (dragged from a web page) → the vault. */
  vaultFetchImage(url: string): Promise<string>
  /** Files changed outside the app (another editor, Explorer). */
  onVault(cb: (paths: string[]) => void): () => void
  /** A picture / a recording appeared in the vault (fetched for a shared note, pasted, put back, put there outside). */
  onVaultMedia(cb: (rels: string[]) => void): () => void
  /** A link card of a note: the page's title, description, icon — read through the browser's profile (kept a while). */
  linkPreview(url: string): Promise<LinkCardData>
  /** The document (with its pictures, boards, results if chosen) into one .qvdoc file; undefined — cancelled. */
  docExport(path: string): Promise<{ file: string; docs: number; files: number; missing: string[] } | undefined>
  /** A note saved as a PDF / an HTML page (its pictures inside) where the dialog says; undefined — cancelled. */
  noteExport(path: string, format: ExportFormat): Promise<string | undefined>
  /** A .qvdoc file unpacked into a folder of the vault; undefined — cancelled. */
  docImport(dir: string): Promise<{ main: string; paths: string[]; folder?: string } | undefined>
  /** A .qvdoc file (its path on disk — dropped) unpacked into a folder of the vault. */
  docImportFile(dir: string, file: string): Promise<{ main: string; paths: string[]; folder?: string }>
  /** Notes run on a schedule: the jobs, one made / changed (a broken expression — refused), deleted, run now. */
  cronList(): Promise<CronJob[]>
  cronSave(patch: Partial<CronJob>): Promise<CronJob>
  cronRemove(id: string): Promise<void>
  cronRunNow(id: string): Promise<CronRun>
  /** The jobs changed (made, run, followed a renamed note). */
  onCrons(cb: (jobs: CronJob[]) => void): () => void
}
