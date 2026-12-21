import type { EditorView } from '@codemirror/view'
import type { CommandContext } from '@nb/commands/command'
import { noteRun } from '@nb/engine'
import { noteVarNames } from '@nb/domain/tableVars'
import { apiMapHosts, tabs as browserTabs } from '@renderer/lib/browser'
import { dbConns, loadConns } from '@renderer/lib/sqlDb'
import { dateFormat } from '@renderer/lib/dateFormats'
import { shortId } from '@shared/id'

/**
 * What an «@» command may ask of the editor: the note, its values, the app's state (connections, the browser's site).
 * `written` — text about to go in with it (a template's pieces before it): its names are taken too.
 */
export function commandContext(view: EditorView, notePath: string, query: string, written = ''): CommandContext {
  const ctx = () => (notePath ? noteRun(notePath).ctx : {})
  return {
    latin: /^[a-z]/i.test(query.trim()),
    notePath,
    freeName(base, numbered) {
      const text = written ? `${view.state.doc.toString()}\n${written}` : view.state.doc.toString()
      // (the blocks' and tables' names — the ones given to tables not named yet too; any `name=` in the text)
      const taken = noteVarNames(text)
      for (let n = 1; ; n++) {
        const name = n === 1 && !numbered ? base : `${base}${n}`
        if (!taken.has(name) && !new RegExp(`name=${name}(\\s|$)`, 'm').test(text)) return name
      }
    },
    newestListName() {
      const c = ctx()
      return Object.keys(c)
        .filter((k) => Array.isArray(c[k].value))
        .sort((a, b) => c[b].at - c[a].at)[0]
    },
    firstDbConnection: () => dbConns.value[0]?.name ?? '',
    currentSiteUrl() {
      const host = [...apiMapHosts.value].sort((a, b) => b.last - a.last)[0]?.host
      const tab = browserTabs.value.find((t) => host && /^https?:/.test(t.url) && new URL(t.url).host === host) ?? browserTabs.value.find((t) => /^https?:/.test(t.url))
      return tab?.url ?? (host ? `https://${host}/` : 'https://')
    },
    now: () => new Date(),
    dateFormat: () => dateFormat.value,
    newId: () => shortId(),
  }
}
/** The database connections loaded (a new query block takes the first one). */
export const loadDbConnections = () => void loadConns()
