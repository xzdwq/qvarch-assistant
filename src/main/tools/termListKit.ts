import { LIST_EDIT_MAX, type ListEdit } from '../../shared/terminalListEdits'

/** What the tools of the terminal's lists (presets, variables, reactions) share: their schemas and answers. */
type Named = { id: string; name: string }

/** The schema of a saving tool: several items at once, each — these fields. */
export const itemsSchema = (properties: Record<string, unknown>) => ({
  type: 'object',
  properties: {
    items: {
      type: 'array',
      maxItems: LIST_EDIT_MAX,
      description: 'Все сразу одним вызовом; ошибка в одном — не сохранится ни один',
      items: { type: 'object', properties: { id: { type: 'string', description: 'Изменить существующий (передавай только то, что меняется); без id — новый' }, ...properties } },
    },
  },
  required: ['items'],
})
export const idsSchema = { type: 'object', properties: { ids: { type: 'array', items: { type: 'string' }, description: 'id удаляемых' } }, required: ['ids'] }

const named = (list: readonly Named[]) => list.map((x) => `«${x.name}» (id: ${x.id})`).join(', ')
/** What a saving did, by what was done. */
export const savedText = <T extends Named>(e: ListEdit<T>): string =>
  [e.added.length && `Добавлено ${e.added.length}: ${named(e.added)}`, e.changed.length && `Изменено ${e.changed.length}: ${named(e.changed)}`, e.same.length && `Уже были, не тронуты ${e.same.length}: ${named(e.same)}`].filter(Boolean).join('\n')
export const droppedText = (list: readonly Named[]): string => `Удалено ${list.length}: ${named(list)}`
