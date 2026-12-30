import type { ActionDone, ActionRun } from '@shared/actions/action'
import { jiraLink } from '@shared/noteEvents'
import { isSafePath } from '@shared/safe/safePath'
import type { ActionValue } from '@shared/values/value'
import { showValue } from '@shared/values/values'
import { serializeBoard } from '@shared/whiteboard'
import { starterText } from '@nb/commands/noteStarters'
import { dirOf, noteName } from '@nb/domain/notePaths'
import { curPane } from '@nb/workspace/paneLayout'
import { loadTree } from '@nb/workspace/vaultTreeStore'
import { shortId } from '@shared/id'
import { freshBoard } from '../../lib/boardPrefs'
import { apiMapHosts, tabs } from '../../lib/browser'
import { dateFormat } from '../../lib/dateFormats'
import { useEmoji } from '../../lib/emoji'
import { openNote } from '../../lib/mentions'
import { dbConns, loadConns } from '../../lib/sqlDb'
import { openDailyNote } from '../../lib/dailyNote'
import { taskSummary } from '../../lib/taskSummary'
import { todayKey } from '../../lib/today'

/** Where a new thing goes: beside the note open (the safe's document — never: into the root). */
function dirHere(): string {
  const path = curPane()?.active
  return path && !isSafePath(path) ? dirOf(path) : ''
}
const opt = (v: ActionValue | undefined): string | undefined => (v === undefined ? undefined : String(v))
const placed = (dir: string): string => (dir ? ` в «${dir}»` : '')

/** A file of the notebook made and shown. */
async function made(kind: 'note' | 'board', what: string, name: string | undefined, text: string): Promise<ActionDone> {
  const dir = dirHere()
  const path = await window.qa.vaultCreate(dir, kind, name, text)
  await loadTree()
  await openNote(path)
  return { said: `${what} «${noteName(path)}»${placed(dir)}`, value: path }
}
const note = (name: string | undefined, text: string) => made('note', 'Создана заметка', name, text)

/** The page the browser shows a site of (a request, a scenario begins with its address). */
function siteUrl(): string {
  const host = [...apiMapHosts.value].sort((a, b) => b.last - a.last)[0]?.host
  return tabs.value.find((t) => /^https?:/.test(t.url))?.url ?? (host ? `https://${host}/` : 'https://')
}
/** A new note begun with an «@» command's component. */
export async function newNoteWith(command: string, name: ActionValue | undefined): Promise<ActionDone> {
  await loadConns().catch(() => undefined)
  return note(opt(name), starterText(command, { firstDbConnection: () => dbConns.value[0]?.name ?? '', currentSiteUrl: siteUrl, dateFormat: () => dateFormat.value, newId: () => shortId() }))
}

export const runs: Record<string, ActionRun> = {
  new: ({ name, text }) => note(opt(name), opt(text) ?? ''),
  newBoard: ({ name }) => made('board', 'Создана доска', opt(name), serializeBoard(freshBoard())),
  async newFolder({ name }) {
    const dir = dirHere()
    const path = await window.qa.vaultCreate(dir, 'folder', String(name))
    await loadTree()
    return { said: `Создана папка «${path.split('/').pop()}»${placed(dir)}` }
  },
  async taskNote({ task }) {
    const key = String(task)
    const summary = await taskSummary(key)
    return note([key, summary].filter(Boolean).join(' '), `${jiraLink(key, summary)}\n\n`)
  },
  async daily({ day }) {
    const of = String(day ?? todayKey.value)
    return { said: `Открыта заметка дня ${showValue('date', of)}`, value: await openDailyNote(of) }
  },
  emojiNote: ({ emoji }) => note(undefined, `${String(emoji)} `),
  async copyEmoji({ emoji }) {
    await navigator.clipboard.writeText(String(emoji))
    useEmoji(String(emoji))
    return { said: `${String(emoji)} скопирован` }
  },
}
