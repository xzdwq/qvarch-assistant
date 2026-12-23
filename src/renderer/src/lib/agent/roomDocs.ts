import { computed, watch } from 'vue'
import { chatDocIndex, staleChatTitles, withChatDoc, withChatTitle, withoutChatDoc } from '@shared/agent/chatDoc'
import type { ChatBound } from '@shared/agent/chatDocTabs'
import { propMap, type PropValue } from '@shared/notebook/noteProps'
import type { VaultNode } from '@shared/vault'
import { files, loadTree, tree } from '@nb/workspace/vaultTreeStore'
import { docs, loadedDoc, save, setText } from '@nb/workspace/noteDocs'
import { docPaths, readonlyPath, sharedDocOfPath } from '@nb/workspace/sharedDocs'
import { withDocDirs } from '@shared/agent/docBindings'
import { placesOf } from './places'
import { chatRoomsIn } from '@nb/blocks/chat/model'
import { isRecord, readStored } from '../storedRef'
import { roomOf } from '../chat'
import { roomPaths } from './roomPaths'

/**
 * A panel chat's documents in the notebook, many to many and both ways: a note given to a chat holds the chat's link
 * in its properties (shared/agent/chatDoc) — the chat's notes are read from the notes themselves (the tree's
 * properties, an open note's text as it is typed), so a link deleted in a note's properties takes the note from the
 * chat too. A folder holds no properties: the folders given to a chat are kept with the chat, on this computer. A
 * chat made in a note (its block) has that note as its home, wherever it is opened.
 */

/** Where each chat's folders are kept. */
const FOLDERS_KEY = 'qa.agent.roomFolders'
const isFolderMap = (v: unknown): v is Record<string, string[]> => isRecord(v) && Object.values(v).every((x) => Array.isArray(x) && x.every((p) => typeof p === 'string'))
const folderMap = roomPaths<string[]>(FOLDERS_KEY, isFolderMap)

/** A note as the chats see it: its properties (the chats given it) and the chats whose blocks it holds. */
interface NoteFacts {
  props?: Record<string, PropValue>
  chats: readonly string[]
}
/** An open note's facts as typed, read again only when its text changed. */
const typed = new Map<string, { text: string; facts: NoteFacts }>()
function typedFacts(path: string, text: string): NoteFacts {
  const hit = typed.get(path)
  if (hit?.text === text) return hit.facts
  const facts = { props: propMap(text), chats: chatRoomsIn(text) }
  typed.set(path, { text, facts })
  return facts
}
/** Every note with its facts: an open one's as typed, the others' as the tree read them. */
function* notesWithFacts(nodes: readonly VaultNode[]): Generator<readonly [string, NoteFacts]> {
  for (const n of nodes) {
    if (n.dir) {
      yield* notesWithFacts(n.children ?? [])
      continue
    }
    const open = docs.get(n.path)
    yield [n.path, open?.loaded ? typedFacts(n.path, open.text) : { props: n.props, chats: n.chats ?? [] }]
  }
}
/** Each chat's notes given to it, and the note each chat was made in (its block there; the first such note). */
const index = computed(() => {
  const notes = [...notesWithFacts(tree.value)]
  const homes = new Map<string, string>()
  for (const [path, f] of notes) for (const room of f.chats) if (!homes.has(room)) homes.set(room, path)
  return { given: chatDocIndex(notes.map(([path, f]) => [path, f.props] as const)), homes }
})

/**
 * The note a chat was made in — its block there, or a shared note's comment thread — wherever the chat is opened (the
 * panel too): it goes on working in it. The block deleted — the note is the chat's home no more.
 */
export function homeOf(room: string): string | undefined {
  const doc = roomOf(room)?.doc
  return index.value.homes.get(room) ?? (doc ? docPaths.get(doc) : undefined)
}
/** The notes given to a chat (in the tree's order; its home not among them). */
export const docsOf = (room: string): string[] => {
  const home = homeOf(room)
  return (index.value.given.get(room) ?? []).filter((p) => p !== home)
}
/** The folders given to a chat that are there (deleted or moved — not listed). */
export const foldersOf = (room: string): string[] => (folderMap.of(room) ?? []).filter((f) => isVaultFolder(f))
/** Everything a chat is given. */
export function boundOf(room: string): ChatBound {
  const home = homeOf(room)
  return { ...(home ? { home } : {}), docs: docsOf(room), folders: foldersOf(room) }
}
/** The folders given to a chat that are gone (deleted, moved): told, to be taken away. */
export const lostFoldersOf = (room: string): string[] => (folderMap.of(room) ?? []).filter((f) => !isVaultFolder(f))

/** A folder of the vault (an empty one too). */
export const isVaultFolder = (path: string): boolean => files.value.some((p) => p.startsWith(`${path}/`)) || hasDir(tree.value, path)
function hasDir(nodes: readonly VaultNode[], path: string): boolean {
  return nodes.some((n) => n.dir && (n.path === path || (path.startsWith(`${n.path}/`) && hasDir(n.children ?? [], path))))
}

/** A note's text changed through the notebook's document (open editors see it at once) and saved. */
async function rewrite(path: string, change: (text: string) => string): Promise<void> {
  if (readonlyPath(path)) throw new Error(`Заметка «${path}» только для чтения — её не изменить`)
  const text = (await loadedDoc(path)).text
  const next = change(text)
  if (next === text) return
  setText(path, next)
  await save(path)
}

/**
 * A chat's folders written into a note's `dirs` — not in a shared note: the paths of this computer are not given to
 * its other readers.
 */
const withDirs = (path: string, text: string, dirs: readonly string[]): string => (sharedDocOfPath(path) ? text : withDocDirs(text, dirs))
/**
 * A note given to a chat: the chat's link into its properties (`chats`), the chat's folders of the computer too
 * (`dirs`) — the properties made when there are none, what is there kept, nothing written twice.
 */
export const bindDoc = (room: { id: string; title: string }, path: string): Promise<void> => rewrite(path, (t) => withDirs(path, withChatDoc(t, room), placesOf(room.id)))
/**
 * The notes a chat's AI made or changed in a turn — the chat's: each gets the chat's link (its home and the notes given
 * already aside; a read-only one — left). A board holds no properties: it comes to the chat in a note's block.
 */
export async function bindWritten(room: { id: string; title: string }, paths: readonly string[]): Promise<void> {
  const have = new Set([homeOf(room.id), ...docsOf(room.id)])
  for (const p of paths) if (p.endsWith('.md') && !have.has(p) && !readonlyPath(p)) await bindDoc(room, p).catch(() => undefined)
}
/** A note taken from a chat (its link out of the note's properties). */
export const unbindDoc = (room: string, path: string): Promise<void> => rewrite(path, (t) => withoutChatDoc(t, room))
/** A folder given to a chat. */
export function bindFolder(room: string, path: string): void {
  const now = folderMap.of(room) ?? []
  if (!now.includes(path)) folderMap.set(room, [...now, path])
}
/** A folder taken from a chat. */
export function unbindFolder(room: string, path: string): void {
  const left = (folderMap.of(room) ?? []).filter((f) => f !== path)
  folderMap.set(room, left.length ? left : undefined)
}
/** Everything taken from a chat. */
export async function unbindAll(room: string): Promise<void> {
  folderMap.set(room, undefined)
  await Promise.all(docsOf(room).map((p) => unbindDoc(room, p)))
}

// ---------- a chat renamed: its notes' links under the new title ----------
/** The notes whose `chats` name a chat under its old title, with those chats (one's own chats only: their titles known). */
const staleTitles = computed(() => {
  const out: Array<{ path: string; rooms: string[] }> = []
  for (const [path, f] of notesWithFacts(tree.value)) {
    const rooms = staleChatTitles(f.props, (id) => roomOf(id)?.title)
    if (rooms.length) out.push({ path, rooms })
  }
  return out
})
/** The notes being rewritten now (a change seen again before its save — not written twice). */
const retitling = new Set<string>()
watch(staleTitles, (list) => {
  for (const { path, rooms } of list) {
    if (retitling.has(path) || readonlyPath(path)) continue
    retitling.add(path)
    void rewrite(path, (t) => rooms.reduce((text, id) => withChatTitle(text, { id, title: roomOf(id)?.title ?? '' }), t))
      .catch(() => undefined)
      .finally(() => retitling.delete(path))
  }
})

// ---------- a chat given another folder of the computer: its notes' `dirs` get it too ----------
/** Each chat's folders as last seen (a folder added since — written into the chat's notes; one taken away — left there). */
let seenPlaces = new Map<string, readonly string[]>()
watch(
  () => new Map([...index.value.given.keys()].map((room) => [room, placesOf(room)] as const)),
  (now) => {
    for (const [room, list] of now) {
      const before = seenPlaces.get(room)
      // (a chat met for the first time: its notes were bound with its folders then — nothing new now)
      if (!before) continue
      const added = list.filter((p) => !before.some((b) => b.toLowerCase() === p.toLowerCase()))
      if (!added.length) continue
      for (const path of docsOf(room)) if (!readonlyPath(path)) void rewrite(path, (t) => withDirs(path, t, added)).catch(() => undefined)
    }
    seenPlaces = now
  },
  { immediate: true },
)

// ---------- the one document per chat kept before (on this computer): moved into the notes once ----------
const OLD_KEY = 'qa.agent.roomDocs'
const isPathMap = (v: unknown): v is Record<string, string> => isRecord(v) && Object.values(v).every((x) => typeof x === 'string')
let moving: Promise<void> | undefined
/** The chats' old documents given to them anew (their notes get the link in their properties); then forgotten. */
export function moveOldRoomDocs(titleOf: (room: string) => string): Promise<void> {
  return (moving ??= (async () => {
    const old = readStored(OLD_KEY, {}, isPathMap)
    if (!Object.keys(old).length) return
    if (!files.value.length) await loadTree()
    for (const [room, path] of Object.entries(old)) if (files.value.includes(path)) await bindDoc({ id: room, title: titleOf(room) }, path).catch(() => undefined)
    localStorage.removeItem(OLD_KEY)
  })())
}
