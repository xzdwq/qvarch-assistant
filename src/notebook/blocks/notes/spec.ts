import type { BlockSpec } from '../../domain/blockSpec'
import { fenceOfLang, heightPerLine } from '../detectors'
import { QUERY_VIEWS, queryMd } from '../../../shared/notebook/noteQuery'

/** A collection: the notes picked by folder, tags and properties, as a table, a list or a board (```notes). */
export const spec: BlockSpec<'notes'> = {
  kind: 'notes',
  title: 'Подборка',
  detect: fenceOfLang('notes'),
  estimateHeight: heightPerLine(60, 26),
  rawEditable: true,
  ai: { guide: [
    'Подборка заметок по их свойствам (front matter `---` в начале заметки: status, owner, due, tags…), тегам и папке — живая таблица, список или доска (канбан).',
    'Строки: folder: папка; tag: тег1, тег2 (все сразу); where: ключ оп значение — оп = != < > <= >= ~ (содержит), значение today / today+7 для дат, `where: ключ` — есть значение; несколько where — все сразу.',
    `sort: ключ или -ключ (по убыванию); columns: ключи через запятую; view: ${QUERY_VIEWS.join(' | ')}; group: ключ (колонки доски); limit: N; height: N — высота в px, прокрутка внутри.`,
    'Свои поля заметки: file.name, file.folder, file.modified, file.created. На доске карточку можно перетащить — свойство заметки поменяется.',
  ].join('\n') },
  commands: [
    {
      id: 'notes',
      order: 200,
      group: 'data',
      title: 'Подборка',
      hint: 'Заметки по свойствам, тегам и папке: таблица, список или доска',
      icon: 'layers',
      words: ['подборка', 'коллекция', 'база', 'notes', 'collection', 'query', 'dataview', 'канбан', 'kanban', 'доска задач'],
      run: () => ({ kind: 'insertBlock', markdown: queryMd({ tags: [], where: [{ key: 'status' }], sort: [], columns: [], view: 'table' }) }),
    },
  ],
}
