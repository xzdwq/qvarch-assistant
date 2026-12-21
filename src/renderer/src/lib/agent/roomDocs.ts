import { computed } from 'vue'
import { chatDocIndex, withChatDoc, withoutChatDoc } from '@shared/agent/chatDoc'
import type { ChatBound } from '@shared/agent/chatDocTabs'
import { propMap, type PropValue } from '@shared/notebook/noteProps'
import type { VaultNode } from '@shared/vault'
import { files, loadTree, tree } from '@nb/workspace/vaultTreeStore'
import { docs, loadedDoc, save, setText } from '@nb/workspace/noteDocs'
import { readonlyPath } from '@nb/workspace/sharedDocs'
import { isRecord, readStored } from '../storedRef'
import { roomPaths } from './roomPaths'

/**
 * A panel chat's documents in the notebook, many to many and both ways: a note given to a chat holds the chat's link
 * in its properties (shared/agent/chatDoc) — the chat's notes are read from the notes themselves (the tree's
 * properties, an open note's text as it is typed), so a link deleted in a note's properties takes the note from the
 * chat too. A folder holds no properties: the folders given to a chat are kept with the chat, on this computer.
 */

/** Where each chat's folders are kept. */
const FOLDERS_KEY = 'qa.agent.roomFolders'
const isFolderMap = (v: unknown): v is Record<string, string[]> => isRecord(v) && Object.values(v).every((x) => Array.isArray(x) && x.every((p) => typeof p === 'string'))
const folderMap = roomPaths<string[]>(FOLDERS_KEY, isFolderMap)

/** An open note's properties as typed, read again only when its text changed. */
const typed = new Map<string, { text: string; props: Record<string, PropValue> }>()
function typedProps(path: string, text: string): Record<string, PropValue> {
  const hit = typed.get(path)
  if (hit?.text === text) return hit.props
  const props = propMap(text)
  typed.set(path, { text, props })
  return props
}
/** Every note with its properties: an open one's as typed, the others' as the tree read them. */
function* notesWithProps(nodes: readonly VaultNode[]): Generator<readonly [string, Record<string, PropValue> | undefined]> {
  for (const n of nodes) {
    if (n.dir) {
      yield* notesWithProps(n.children ?? [])
      continue
    }
    const open = docs.get(n.path)
    yield [n.path, open?.loaded ? typedProps(n.path, open.text) : n.props]
  }
}
/** Each chat's notes. */
const index = computed(() => chatDocIndex(notesWithProps(tree.value)))

/** The notes given to a chat (in the tree's order). */
export const docsOf = (room: string): string[] => index.value.get(room) ?? []
/** The folders given to a chat that are there (deleted or moved — not listed). */
export const foldersOf = (room: string): string[] => (folderMap.of(room) ?? []).filter((f) => isVaultFolder(f))
/** Everything a chat is given. */
export const boundOf = (room: string): ChatBound => ({ docs: docsOf(room), folders: foldersOf(room) })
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

/** A note given to a chat (its link put into the note's properties). */
export const bindDoc = (room: { id: string; title: string }, path: string): Promise<void> => rewrite(path, (t) => withChatDoc(t, room))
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
