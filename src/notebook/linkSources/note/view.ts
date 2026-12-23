import { dirOf, noteName, wikiTargets } from '@nb/domain/notePaths'
import { queryNotes } from '@nb/workspace/notePropsIndex'
import { hasWords, queryWords, type LinkSourceView } from '../linkSource'

/** The notes the query names by their path, the last changed first. */
export const view: LinkSourceView = {
  find(query, limit) {
    const w = queryWords(query)
    const all = queryNotes.value
    const targetOf = wikiTargets(all.map((n) => n.path))
    return all
      .filter((n) => hasWords(n.path, w))
      .sort((a, b) => (b.mtime ?? 0) - (a.mtime ?? 0))
      .slice(0, limit)
      .map((n) => ({ label: noteName(n.path), detail: dirOf(n.path), item: `[[${targetOf(n.path)}]]` }))
  },
}
