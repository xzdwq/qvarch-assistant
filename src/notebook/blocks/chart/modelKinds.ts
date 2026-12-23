/**
 * What a chart can be: its types (how it is drawn) and its analyses (what of a table it shows) — names, hints and
 * what each asks for. How each is drawn / computed — modelDraw / modelStats, a table by these ids.
 */

/** The chart types: their names, hints and whether series may be stacked. */
export const CHART_TYPES = [
  { id: 'bar', title: 'Столбцы', hint: 'Сравнить значения по подписям', stackable: true },
  { id: 'hbar', title: 'Полосы', hint: 'Столбцы лёжа — для длинных подписей и рейтингов', stackable: true },
  { id: 'line', title: 'Линии', hint: 'Изменение во времени', stackable: false },
  { id: 'step', title: 'Ступени', hint: 'Значение держится до следующего изменения', stackable: false },
  { id: 'area', title: 'Области', hint: 'Объём во времени; накоплением — вклад каждого ряда', stackable: true },
  { id: 'scatter', title: 'Точки', hint: 'Разброс: подписи-числа по горизонтали, значения по вертикали', stackable: false },
  { id: 'waterfall', title: 'Водопад', hint: 'Как прибавки и убавки складываются в итог; несколько рядов — у каждого свой, столбики рядом', stackable: false },
  { id: 'pie', title: 'Круговая', hint: 'Доли целого; несколько рядов — круг на каждый', stackable: false },
  { id: 'donut', title: 'Кольцевая', hint: 'Доли целого с итогом в центре; несколько рядов — кольцо на каждый', stackable: false },
  { id: 'radar', title: 'Радар', hint: 'Профили рядов по нескольким показателям', stackable: false },
  { id: 'funnel', title: 'Воронка', hint: 'Сколько остаётся от этапа к этапу; несколько рядов — воронка на каждый', stackable: false },
  { id: 'heatmap', title: 'Тепловая карта', hint: 'Подписи × ряды цветом — для перекрёстных таблиц', stackable: false },
  { id: 'candle', title: 'Свечи', hint: 'Японские свечи (K-линии) для курсов и цен: ряды «открытие, максимум, минимум, закрытие» (по названиям); иначе свеча — от первого ряда (строки) к последнему, тени — наименьшее и наибольшее из всех; один ряд — свеча от закрытия к закрытию', stackable: false },
] as const satisfies ReadonlyArray<{ id: string; title: string; hint: string; stackable: boolean }>
export type ChartType = (typeof CHART_TYPES)[number]['id']
export const isChartType = (s: string): s is ChartType => CHART_TYPES.some((t) => t.id === s)
export const chartTypeOf = (type: ChartType) => CHART_TYPES.find((t) => t.id === type) ?? CHART_TYPES[0]

/** What an analysis asks of the table: a column of labels or groups, a column of numbers, a second grouping… */
export const STAT_PARAMS = ['labels', 'by', 'value', 'split', 'agg', 'top', 'window'] as const
export type StatParam = (typeof STAT_PARAMS)[number]

/** The analyses: what of the table the chart shows (the table's cells need not be numbers). */
export const CHART_STATS = [
  { id: 'values', title: 'Как есть', hint: 'Подписи — первый столбец (или «Колонка») либо заголовки столбцов (см. «Подписи»), значения — столбцы с числами; ячейки без чисел пропускаются', empty: 'В таблице нет столбцов с числами — выберите анализ: количество по значениям, частота слов, перекрёстная…', params: ['labels', 'by', 'value'], top: 0 },
  { id: 'count', title: 'Количество по значениям', hint: 'Сколько строк с каждым значением колонки (без колонки — первой текстовой с повторами) — самые частые', empty: 'В колонке нет значений', params: ['by', 'top'], top: 12 },
  { id: 'words', title: 'Частота слов', hint: 'Сколько раз встречается каждое слово колонки (без колонки — текстовой с самыми длинными текстами; служебные слова не считаются); в колонке чисел или дат, и в таблице без текста — каждая ячейка как слово', empty: 'В таблице нет значений', params: ['by', 'top'], top: 15 },
  { id: 'group', title: 'Сводная по группам', hint: 'Строки по значениям колонки, число — сумма, среднее, медиана, мин, макс или количество; «Подписи: заголовки» — каждый столбец целиком в одно число', empty: 'Нет строк для групп или столбцов с числами', params: ['labels', 'by', 'value', 'agg', 'top'], top: 0 },
  { id: 'cross', title: 'Перекрёстная', hint: 'Строк на каждое сочетание двух колонок: подписи — «Колонка», ряды — «Разбивка»', empty: 'Нужны две колонки со значениями — «Колонка» и «Разбивка»', params: ['by', 'split', 'top'], top: 12 },
  { id: 'timeline', title: 'Динамика по датам', hint: 'Строк (или число колонки значений) по дням, неделям или месяцам колонки с датами — в любом формате компонента «Дата», и своих тоже', empty: 'Нужна колонка с датами — в любом формате компонента «Дата» (23.12.2026, 23 декабря 2026, 2026-12-23…)', params: ['by', 'value', 'agg'], top: 0 },
  { id: 'histogram', title: 'Распределение', hint: 'Сколько чисел колонки (без колонки — всех столбцов с числами) попало в каждый интервал', empty: 'Нужна колонка с числами', params: ['value'], top: 0 },
  { id: 'running', title: 'Накопительный итог', hint: 'Каждый ряд — сумма с начала', empty: 'В таблице нет столбцов с числами', params: ['labels', 'by', 'value'], top: 0 },
  { id: 'moving', title: 'Скользящее среднее', hint: 'Ряды, сглаженные средним по последним N значениям', empty: 'В таблице нет столбцов с числами', params: ['labels', 'by', 'value', 'window'], top: 0 },
  { id: 'share', title: 'Доли, %', hint: 'Каждое значение ряда — процент от итога ряда', empty: 'В таблице нет столбцов с числами', params: ['labels', 'by', 'value'], top: 0 },
] as const satisfies ReadonlyArray<{ id: string; title: string; hint: string; empty: string; params: readonly StatParam[]; top: number }>
export type ChartStat = (typeof CHART_STATS)[number]['id']
export const isChartStat = (s: string): s is ChartStat => CHART_STATS.some((t) => t.id === s)
export const chartStatOf = (stat: ChartStat) => CHART_STATS.find((s) => s.id === stat) ?? CHART_STATS[0]
export const statAsks = (stat: ChartStat, p: StatParam): boolean => (chartStatOf(stat).params as readonly StatParam[]).includes(p)

/** Where the labels of a table «as is» come from: a column of it, or its heads (every column holds values then). */
export const CHART_LABELS = [
  { id: 'auto', title: 'Авто', hint: 'Первый столбец, если в нём текст; если числа — заголовки столбцов' },
  { id: 'column', title: 'Первый столбец', hint: 'Первый столбец (или «Колонка») — подписи, остальные столбцы — значения' },
  { id: 'heads', title: 'Заголовки', hint: 'Все столбцы — значения: подписи из заголовков, ряд на каждую строку' },
] as const
export type ChartLabels = (typeof CHART_LABELS)[number]['id']
export const isChartLabels = (s: string): s is ChartLabels => CHART_LABELS.some((l) => l.id === s)

/** How a group's numbers become one. */
export const CHART_AGGS = [
  { id: 'sum', title: 'Сумма' },
  { id: 'avg', title: 'Среднее' },
  { id: 'median', title: 'Медиана' },
  { id: 'min', title: 'Минимум' },
  { id: 'max', title: 'Максимум' },
  { id: 'count', title: 'Количество' },
] as const
export type ChartAgg = (typeof CHART_AGGS)[number]['id']
export const isChartAgg = (s: string): s is ChartAgg => CHART_AGGS.some((a) => a.id === s)
