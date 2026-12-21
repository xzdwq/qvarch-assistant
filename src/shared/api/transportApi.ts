import type { LocalChat } from '../transport/localChat'
import type { PlacedDoc } from '../docBundle'
import type { ChatCacheData } from '../transport/chatOffline'
import type { ChatFile } from '../transport/chat'
import type { TransportState } from '../transport/constants'
import type { ResultsPage, ResultsPut, ResultsPutReply, TransportEvent } from '../transport/protocol'
import type { SharedFolderLink } from '../transport/sharedFolder'
import type { KeptState } from '../transport/sharedText'
import type { MediaReport } from '../transport/space'

/** The transport server: the connection, shared documents and folders, chats and their files. */
export interface QaTransportApi {
  /** The transport server (Настройки → Сервер и чат): the connection's state, the access code (kept encrypted). */
  transportState(): Promise<TransportState>
  onTransport(cb: (s: TransportState) => void): () => void
  transportSetCode(code: string): Promise<TransportState>
  transportReconnect(): Promise<void>
  /** A method of the server: chat, shared spaces, documents (renderer: lib/transport.ts types it by TransportMethods). */
  serverCall(method: string, params: unknown): Promise<unknown>
  /** A shared document's state as kept on this computer (Yjs, base64; '' — none) / kept. */
  sharedLoad(doc: string): Promise<KeptState | null>
  sharedSave(doc: string, kept: KeptState): Promise<void>
  /**
   * A shared note's pictures, recordings, test files in step with the server: what it lacks sent, what this computer
   * lacks fetched (`ways` — only one of them); the files fetched.
   */
  sharedMedia(space: string, rels: string[], ways?: { send?: boolean; fetch?: boolean }): Promise<MediaReport>
  /** A shared note's run results: this device's sent (null — taken away) / what changed after a number fetched. */
  sharedResultsPut(space: string, doc: string, changes: ResultsPut['changes']): Promise<ResultsPutReply>
  sharedResultsGet(space: string, doc: string, since: number): Promise<ResultsPage>
  /** A line into the shared notes' journal (data/shared.log) — what the window did with their files. */
  sharedLog(line: string): void
  /** A file sent into a chat (kept on the server and here): what a message carries of it. */
  chatFilePut(room: string, name: string, mime: string, bytes: Uint8Array): Promise<ChatFile>
  /** The chats kept on this computer only (one's own, with one's agents). */
  localChats(): Promise<LocalChat[]>
  localChatSave(chat: LocalChat): Promise<void>
  /** A local chat taken away (brought to the server). */
  localChatDrop(id: string): Promise<void>
  /** The server's chats as last seen (none kept — null): shown when the app starts with no server. */
  chatCache(): Promise<ChatCacheData | null>
  chatCacheSave(cache: ChatCacheData): Promise<void>
  /** The reactions offered first (the ones this person puts most). */
  chatQuickReactions(): Promise<string[]>
  /** A reaction put (counted): the reactions offered first now. */
  chatReactionPut(emoji: string): Promise<string[]>
  /** A chat's file: kept here, else fetched. */
  chatFileGet(room: string, id: string): Promise<Uint8Array>
  /** A chat's file saved where one picks (false — not saved). */
  chatFileSave(room: string, id: string, name: string): Promise<boolean>
  /** A note / a folder of the notebook sent into a chat as one file (its export, .qvdoc; run results with it — or not). */
  chatFileFromNotes(room: string, rel: string, withRuns: boolean): Promise<ChatFile>
  /** A note / a folder received in a chat (a .qvdoc) put into the notebook (in `dir`): what was made; `own` — one's own sent from here: its original, when it is still here. */
  chatFileToNotes(room: string, id: string, dir: string, own?: boolean): Promise<PlacedDoc>
  /** The note / board of the notebook that is this shared document, by its mark (never by name); '' — none. */
  sharedFind(doc: string): Promise<string>
  /** The shared folders of the notebook (their links: the space, where each document was last time). */
  sharedFolders(): Promise<SharedFolderLink[]>
  /** A folder's link kept (null — the folder is no longer shared). */
  sharedFolderLink(dir: string, link: Omit<SharedFolderLink, 'dir'> | null): Promise<void>
  /** The server's events: messages, new rooms, «печатает…», spaces, documents' edits and presence. */
  onServer(cb: (ev: TransportEvent) => void): () => void
  /** A chat to open in the feed (a click on a message's notification): its room. */
  onChatOpen(cb: (room: string) => void): () => void
}
