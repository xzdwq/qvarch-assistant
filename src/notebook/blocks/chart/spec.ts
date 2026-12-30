import type { BlockSpec } from '../../domain/blockSpec'
import { fenceOfLang, fixedHeight } from '../detectors'
import { chartMd, NEW_CHART } from './model'
import { CHART_AGGS, CHART_LABELS, CHART_STATS, CHART_TYPES } from './modelKinds'

const list = (xs: ReadonlyArray<{ id: string; title: string }>) => xs.map((x) => `${x.id} (${x.title.toLowerCase()})`).join(', ')

/** A chart drawn from its own table of data or a table of the note (```chart), by an analysis of its cells. */
export const spec: BlockSpec<'chart'> = {
  kind: 'chart',
  safe: true,
  title: 'График',
  detect: fenceOfLang('chart'),
  estimateHeight: fixedHeight(400),
  rawEditable: true,
  ai: {
    guide: [
      'График: строки настроек key: value, затем своя таблица через | (первая строка — заголовки).',
      `type: ${list(CHART_TYPES)}; title: …; stacked: true — ряды друг на друге.`,
      'candle (японские свечи, курсы): столбцы Открытие | Максимум | Минимум | Закрытие (или open/high/low/close); иначе свеча на подпись — от первого ряда к последнему, тени — мин и макс всех рядов (так сравниваются строки); один ряд курса — свеча от закрытия к закрытию.',
      'source: имя таблицы этой заметки — данные берутся из неё (своей таблицы тогда нет).',
      `stat: что показать из таблицы (ячейки могут быть текстом): ${list(CHART_STATS)}; по умолчанию values — подписи из первого столбца, ряды — столбцы с числами.`,
      `labels: ${list(CHART_LABELS)} — откуда подписи для values / running / moving / share / group: column — первый столбец (или by), heads — все столбцы значения, подписи из заголовков, ряд на строку (у group — каждый столбец одним числом agg); auto — heads, если в первом столбце числа.`,
      `by: колонка подписей / групп / дат / текста (без неё count / group / cross берут текстовую с повторами, words — с самыми длинными текстами, histogram — все числа); value: колонка чисел; split: вторая группировка (для cross); agg: ${list(CHART_AGGS)}; top: N самых частых; window: N строк для moving.`,
    ].join(' '),
  },
  commands: [
    {
      id: 'chart',
      order: 250,
      group: 'data',
      title: 'График',
      hint: 'Столбцы, линии, круговая, радар, воронка, тепловая карта… — по своим данным или таблице заметки',
      icon: 'chart',
      words: ['график', 'диаграмма', 'chart', 'graph', 'plot', 'аналитика', 'гистограмма'],
      run: () => ({ kind: 'insertBlock', markdown: chartMd(structuredClone(NEW_CHART)) }),
    },
  ],
}
