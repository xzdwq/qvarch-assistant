import type { BlockSpec } from '../../domain/blockSpec'
import { heightPerLine } from '../detectors'
import { isSepRow, isTableRow, NEW_TABLE_SIZE, newTable, parseTable, TABLE_META, TABLE_VAR_BASE, tableMd, tableText } from './model'

/** A GFM table (its settings comment over it belongs to it); «@таблица» opens the size picker. */
export const spec: BlockSpec<'table'> = {
  kind: 'table',
  safe: true,
  title: 'Таблица',
  detect: {
    by: 'lines',
    order: 50,
    match(lines, i) {
      const w = TABLE_META.test(lines[i]) ? 1 : 0
      if (!isTableRow(lines[i + w] ?? '') || i + w + 1 >= lines.length || !isSepRow(lines[i + w + 1])) return undefined
      let j = i + w + 2
      while (j < lines.length && isTableRow(lines[j])) j++
      return j - 1
    },
  },
  estimateHeight: heightPerLine(24, 34),
  shownText: (src) => tableText(parseTable(src)),
  rawEditable: true,
  ai: { guide:'Обычная таблица Markdown (GFM): | Колонка | Колонка |, под ней | --- | --- |, дальше строки. В ячейках можно ссылки и **выделение**. Типы колонок (как в базе данных) — строкой над таблицей: <!-- qa:table types=,select,date,check,progress --> (по колонкам через запятую; пусто — текст; есть ещё number и note); select — выбор из значений колонки, check — [x] / [ ], progress — 0…100. Показать доской (канбан) по колонке select — board=N (номер колонки с 0) в той же строке; valign=,middle,bottom — место текста по высоте. hide=1,3 — скрытые колонки (номера с 0): их ячейки ты видишь как ‹скрыто›; оставляй их и само hide как есть.' },
  commands: [
    {
      id: 'table',
      order: 240,
      group: 'data',
      title: 'Таблица',
      hint: 'Таблица — выберите размер',
      icon: 'table',
      keys: ['таблица', 'table', 'grid', 'сетка'],
      run: (c) => ({ kind: 'insertText', text: c.latin ? '@table ' : '@таблица ', keepMenu: true }),
      // (from a template: the picker's start size, named at once)
      preset: (c) => ({ kind: 'insertBlock', markdown: tableMd({ ...newTable(NEW_TABLE_SIZE.c, NEW_TABLE_SIZE.r), name: c.freeName(TABLE_VAR_BASE) }) }),
    },
  ],
}
