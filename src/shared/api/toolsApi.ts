import type { ProjectProfile } from '../release'
import type { TabletMsg, TabletPrefs, TabletState } from '../tablet'
import type { Converted, ConvertOptions, SheetInfo } from '../pdfConvert/constants'
import type { ClipState } from '../clip'
import type { PlaceEntry } from '../agent/places'

/** Tools: the release builder, the pen tablet, PDF signing and converting, saving files, hashes, the clipboard history. */
export interface QaToolsApi {
  /** Release builder: open a project's section (resume — continue its saved build). */
  releaseOpen(projectId: string, resume?: boolean): Promise<void>
  /** A command of the release section (the same as the extension's webview sent). */
  releaseCmd(msg: { command: string } & Record<string, unknown>): Promise<void>
  onRelease(cb: (msg: { command: string } & Record<string, unknown>) => void): () => void
  releaseProjects(): Promise<ProjectProfile[]>
  releaseSaveProject(p: Partial<ProjectProfile>): Promise<ProjectProfile>
  releaseDeleteProject(id: string): Promise<void>
  /** Takes the profiles from the VS Code extension's settings; how many were added. */
  releaseImport(): Promise<number>
  releasePickFolder(): Promise<string | undefined>
  /** Opens the repository (or a file in it) in VS Code — conflicts are resolved there. */
  releaseOpenInCode(path: string): Promise<void>
  /** The pen tablet run by Qvarch: settings, the helper's status, the monitors; live — the pen's samples wanted. */
  tabletState(): Promise<TabletState>
  tabletSet(patch: Partial<TabletPrefs>): Promise<TabletState>
  tabletLive(on: boolean): Promise<void>
  /** The board the pen is mapped onto now: its visible area in physical px from the window's client corner (null — the window). */
  tabletCanvas(rect: { x: number; y: number; w: number; h: number } | null): Promise<void>
  onTablet(cb: (msg: TabletMsg) => void): () => void
  /** PDF signing: the saved drawings (signatures, a handwritten date…) as PNG data URLs. */
  sigList(): Promise<Array<{ id: string; url: string }>>
  /** A folder of the computer listed for the agent panel's places (folders first; `more` — left out). */
  placeList(path: string): Promise<{ entries: PlaceEntry[]; more: number }>
  /** A folder picked in the system's dialog (none — cancelled). */
  placePick(): Promise<string | undefined>
  /** A folder or file opened by the system (Explorer, its program). */
  placeOpen(path: string): Promise<void>
  sigSave(url: string): Promise<string>
  sigDelete(id: string): Promise<void>
  /** Saves a signed PDF where the user picks (a save dialog); undefined when cancelled. */
  pdfSave(bytes: Uint8Array, name: string): Promise<string | undefined>
  /** A spreadsheet's sheets as the print sees them (print areas, filled cells); not an editable book — none. */
  pdfConvertInspect(name: string, bytes: Uint8Array): Promise<SheetInfo[]>
  /** A document (Word, Excel, PowerPoint, text, picture) turned into PDF with the print settings chosen. */
  pdfConvert(name: string, bytes: Uint8Array, options: ConvertOptions): Promise<Converted>
  /** Saves an exported picture where the user picks (a save dialog); undefined when cancelled. */
  imageSave(bytes: Uint8Array, name: string, ext: 'png' | 'svg'): Promise<string | undefined>
  /** Any bytes saved where the user picks (a «save as» dialog for that extension); the path, or undefined. */
  fileSave(bytes: Uint8Array, name: string, ext: string): Promise<string | undefined>
  /** MD5 / SHA-1 / SHA-256 / SHA-512 (hex) of a text, bytes or a file on disk (read as a stream); HMAC with a key. */
  hashOf(src: { text?: string; bytes?: Uint8Array; path?: string }, key?: string): Promise<Record<'md5' | 'sha1' | 'sha256' | 'sha512', string>>
  /** Инструменты · the clipboard's history (texts copied anywhere; kept encrypted, the last 1000). */
  clipGet(): Promise<ClipState>
  clipSet(on: boolean): Promise<ClipState>
  clipRemove(id: string): Promise<void>
  clipClear(): Promise<void>
  clipCopy(id: string): Promise<void>
  onClip(cb: (s: ClipState) => void): () => void
}
