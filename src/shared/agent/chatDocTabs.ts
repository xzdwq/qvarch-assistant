/**
 * A chat's documents as the chat shows them: its tabs — the notes given to it, the notes of the folders given to it,
 * the notes they link to — and a note's facts for the info menu.
 */
import { linksIn } from '../notebook/links'
import { resolveWiki } from '../vault'

/** What a chat is given in the notebook: notes and folders (vault paths). */
export interface ChatBound {
  docs: readonly string[]
  folders: readonly string[]
}

/** Where a tab comes from: a note given to the chat, a note it links to, a note of a folder given to the chat. */
export const DOC_TAB_KINDS = ['doc', 'link', 'folder'] as const
export type DocTabKind = (typeof DOC_TAB_KINDS)[number]
/** Each kind's icon in the tab strip. */
export const DOC_TAB_ICONS: Record<DocTabKind, string> = { doc: 'note', link: 'link', folder: 'folder' }
/** Each kind said in a tab's hint. */
export const DOC_TAB_HINTS: Record<DocTabKind, string> = { doc: 'документ чата', link: 'по ссылке', folder: 'в папке чата' }

export interface DocTab {
  path: string
  kind: DocTabKind
}

/** The most tabs shown (a big folder — its first notes by name). */
export const DOC_TABS_MAX = 30

const isNote = (p: string) => /\.md$/i.test(p)
const byName = new Intl.Collator('ru', { numeric: true, sensitivity: 'base' })

/** A folder's notes, its sub-folders' too (by path; numbers as numbers). */
export const notesInFolder = (folder: string, files: readonly string[]): string[] =>
  files.filter((p) => isNote(p) && p.startsWith(`${folder}/`)).sort(byName.compare)

/**
 * The tabs: the notes given (in their order), then the given folders' notes (by path), then the notes the given ones
 * link to (`textOf` — a note's text, '' — not read yet); each once, at most `max`.
 */
export function chatDocTabs(bound: ChatBound, files: readonly string[], textOf: (path: string) => string, max = DOC_TABS_MAX): DocTab[] {
  const list = [...files]
  const seen = new Set<string>()
  const out: DocTab[] = []
  const add = (path: string | undefined, kind: DocTabKind) => {
    if (!path || seen.has(path) || out.length >= max) return
    seen.add(path)
    out.push({ path, kind })
  }
  for (const d of bound.docs) add(d, 'doc')
  for (const f of bound.folders) for (const p of notesInFolder(f, list)) add(p, 'folder')
  for (const d of bound.docs) for (const l of linksIn(textOf(d))) if (l.kind === 'note') add(resolveWiki(l.target, list), 'link')
  return out
}

/** A note's facts: its size in lines, words and letters, its headings and links. */
export interface DocFacts {
  lines: number
  words: number
  chars: number
  headings: number
  links: number
}
export function docFacts(text: string): DocFacts {
  return {
    lines: text ? text.split('\n').length : 0,
    words: (text.match(/[\p{L}\p{N}]+/gu) ?? []).length,
    chars: text.length,
    headings: (text.match(/^#{1,6}\s/gm) ?? []).length,
    links: linksIn(text).length,
  }
}
