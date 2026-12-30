/// <reference types="vite/client" />
import { NOTE_STARTERS } from '../../../../../notebook/commands/noteStarters'
import type { ActionSaid, ActionSet, AppAction } from '../../../../../shared/actions/action'
import { SETTING_FIELDS, settingAction } from '../../settings/settingFields'

/**
 * Everything the app can be asked to do, found by the build: the owners' `actions.ts` (beside their modules), the settings
 * said as data (`settings/pages/<id>/settings.ts`), a new note with each component that has ready text. Done by `doActions.ts`.
 */
const FOUND = import.meta.glob<ActionSet | undefined>('../../**/actions.ts', { eager: true, import: 'actions' })
const folderOf = (file: string): string => file.split('/').at(-2) ?? ''
/** Each owner's file and what it gives (none — the tests fail on it). */
export const actionFiles = (): ReadonlyArray<{ file: string; id: string; set: ActionSet | undefined }> => Object.entries(FOUND)
    .map(([file, set]) => ({ file, id: folderOf(file), set }))
    .sort((a, b) => (a.set?.order ?? 0) - (b.set?.order ?? 0))

const OWNED: readonly AppAction[] = actionFiles().flatMap(({ id, set }) => Object.entries(set?.actions ?? {}).map(([name, a]) => ({ ...a, id: `${id}.${name}`, home: set!.of })))

/** «Новая заметка: HTTP-запрос» — the folder of such actions' ids. */
export const STARTER = 'noteWith'
const starterSaid = (title: string, hint: string, icon: string, words: readonly string[]): ActionSaid => ({
  title: `Новая заметка: ${title}`,
  words,
  about: hint,
  icon,
  takes: { name: { title: 'название', type: 'text', optional: true } },
  gives: 'note',
  risk: 'write',
  ai: true,
})
const STARTERS: readonly AppAction[] = NOTE_STARTERS.map(({ command: c, of }) => ({ ...starterSaid(c.title, c.hint, c.icon, c.words), id: `${STARTER}.${c.id}`, home: of, ready: true }))

export const APP_ACTIONS: readonly AppAction[] = [...OWNED, ...SETTING_FIELDS.map(settingAction), ...STARTERS]
const BY_ID = new Map(APP_ACTIONS.map((a) => [a.id, a]))
export const appAction = (id: string): AppAction | undefined => BY_ID.get(id)
