import { docLink } from '@shared/notebook/links'
import { dirOf, noteName } from '@nb/domain/notePaths'
import { docPaths } from '@nb/workspace/sharedDocs'
import { hasWords, queryWords, type LinkSourceView } from '../linkSource'

/** The shared notes the query names by their path. */
export const view: LinkSourceView = {
  find(query, limit) {
    const w = queryWords(query)
    return [...docPaths]
      .filter(([, path]) => hasWords(path, w))
      .slice(0, limit)
      .map(([doc, path]) => ({ label: noteName(path), detail: dirOf(path), item: docLink(doc, noteName(path)) }))
  },
}
