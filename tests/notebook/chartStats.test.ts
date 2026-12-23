import { describe, expect, it } from 'vitest'
import { chartMd, parseChart, type ChartModel, type DataTable } from '../../src/notebook/blocks/chart/model'
import { CHART_TYPES } from '../../src/notebook/blocks/chart/modelKinds'
import { chartData, topCounts, wordsOf } from '../../src/notebook/blocks/chart/modelStats'
import { dayOf, dayReader } from '../../src/notebook/blocks/chart/modelTimeline'
import { drawChart } from '../../src/notebook/blocks/chart/modelDraw'
import { candlesOf } from '../../src/notebook/blocks/chart/modelDrawCandle'
import { searchFormats } from '../../src/shared/dateFormat'

const model = (p: Partial<ChartModel>): ChartModel => ({ ...parseChart('```chart\n```'), ...p })
const T: DataTable = {
  head: ['Задача', 'Статус', 'Часы', 'Дата', 'Описание'],
  rows: [
    ['A', 'готово', '2', '2026-01-05', 'Ошибка входа на сайт'],
    ['B', 'в работе', '5', '2026-01-20', 'Вход через почту, ошибка'],
    ['C', 'готово', '1,5', '07.02.2026', 'Новый отчёт'],
    ['D', 'готово', 'нет', '2026-03-01', 'ошибка отчёта'],
  ],
}

describe('chart settings', () => {
  it('a chart of a note’s table keeps its settings and no own table', () => {
    const m = model({ type: 'pie', source: 'table2', stat: 'count', by: 'Статус', top: 5 })
    const md = chartMd(m)
    expect(md).toBe('```chart\ntype: pie\nsource: table2\nstat: count\nby: Статус\ntop: 5\n```')
    expect(parseChart(md)).toMatchObject({ source: 'table2', stat: 'count', by: 'Статус', top: 5 })
  })
  it('unknown values fall back', () => {
    expect(parseChart('```chart\nstat: magic\nagg: mode\ntop: -2\nwindow: x\nA | B\n```')).toMatchObject({ stat: 'values', agg: 'sum', top: 0, window: 3 })
  })
})

describe('chart analyses: a table of any cells', () => {
  it('as is: the labels and the columns of numbers only, a cell that is no number — no value', () => {
    const d = chartData(T, model({}))
    expect(d.labels).toEqual(['A', 'B', 'C', 'D'])
    expect(d.series.map((s) => s.name)).toEqual(['Часы'])
    expect(d.series[0].values.slice(0, 3)).toEqual([2, 5, 1.5])
    expect(d.series[0].values[3]).toBeNaN()
  })
  it('as is, every column numbers: the heads are the labels, each column’s numbers its values', () => {
    const one: DataTable = { head: ['Столбец 1', 'Столбец 2', 'Столбец 3'], rows: [['132', '33', '21']] }
    expect(chartData(one, model({}))).toEqual({ labels: ['Столбец 1', 'Столбец 2', 'Столбец 3'], series: [{ name: 'Значение', values: [132, 33, 21] }] })
    const two: DataTable = { head: ['a', 'b'], rows: [['1', '2'], ['3', '4']] }
    expect(chartData(two, model({})).series).toEqual([
      { name: 'Строка 1', values: [1, 2] },
      { name: 'Строка 2', values: [3, 4] },
    ])
    // (a column named for the labels — its cells along, as asked)
    expect(chartData(two, model({ by: 'a' }))).toEqual({ labels: ['1', '3'], series: [{ name: 'b', values: [2, 4] }] })
  })
  it('the labels chosen: the first column, or the heads — whatever the cells', () => {
    const one: DataTable = { head: ['Столбец 1', 'Столбец 2', 'Столбец 3'], rows: [['132', '33', '21']] }
    expect(chartData(one, model({ labels: 'column' }))).toEqual({ labels: ['132'], series: [{ name: 'Столбец 2', values: [33] }, { name: 'Столбец 3', values: [21] }] })
    expect(chartData(T, model({ labels: 'heads' }))).toEqual({ labels: ['Часы'], series: T.rows.map((r, i) => ({ name: `Строка ${i + 1}`, values: [i === 3 ? NaN : [2, 5, 1.5][i]] })) })
    const md = chartMd(model({ labels: 'heads' }))
    expect(md).toContain('labels: heads')
    expect(parseChart(md).labels).toBe('heads')
    expect(chartMd(model({}))).not.toContain('labels:')
  })
  it('counts by a column, the most first; the rest — «Другие»', () => {
    expect(chartData(T, model({ stat: 'count', by: 'статус' }))).toEqual({ labels: ['готово', 'в работе'], series: [{ name: 'Количество', values: [3, 1] }] })
    expect(topCounts(new Map([['a', 1], ['b', 5], ['c', 2]]), 2)).toEqual([['b', 5], ['c', 2], ['Другие', 1]])
  })
  it('words: case does not count, common words and short ones are left out', () => {
    expect(wordsOf('Вход и ВХОД, на сайт 2026')).toEqual(['вход', 'вход', 'сайт'])
    const d = chartData(T, model({ stat: 'words', by: 'Описание', top: 1 }))
    expect(d).toEqual({ labels: ['ошибка', 'Другие'], series: [{ name: 'Упоминаний', values: [3, 7] }] })
  })
  it('groups: a sum, an average, a count', () => {
    const t: DataTable = { head: ['Кто', 'Часы'], rows: [['а', '1'], ['б', '4'], ['а', '3']] }
    expect(chartData(t, model({ stat: 'group', agg: 'sum' })).series[0].values).toEqual([4, 4])
    expect(chartData(t, model({ stat: 'group', agg: 'avg' })).series[0].values).toEqual([2, 4])
    expect(chartData(t, model({ stat: 'group', agg: 'count' }))).toEqual({ labels: ['а', 'б'], series: [{ name: 'Количество', values: [2, 1] }] })
  })
  it('a cross table: rows by one column, a series per value of the other', () => {
    const t: DataTable = { head: ['Кто', 'Статус'], rows: [['а', 'да'], ['а', 'нет'], ['б', 'да'], ['а', 'да']] }
    expect(chartData(t, model({ stat: 'cross', by: 'Кто', split: 'Статус' }))).toEqual({
      labels: ['а', 'б'],
      series: [
        { name: 'да', values: [2, 1] },
        { name: 'нет', values: [1, 0] },
      ],
    })
  })
  it('by dates: the period fits the span, the empty ones between too', () => {
    expect(dayOf('07.02.2026')).toBe(Date.UTC(2026, 1, 7))
    expect(dayOf('2026-02-30')).toBeUndefined()
    expect(dayOf('5 января 2026 10:30')).toBe(Date.UTC(2026, 0, 5))
    expect(dayOf('2026-01-05T10:00:00Z')).toBe(Date.UTC(2026, 0, 5))
    expect(dayOf('05.01.26')).toBe(Date.UTC(2026, 0, 5))
    const d = chartData(T, model({ stat: 'timeline', by: 'Дата' }))
    expect(d.labels).toEqual(['с 05.01', 'с 12.01', 'с 19.01', 'с 26.01', 'с 02.02', 'с 09.02', 'с 16.02', 'с 23.02'])
    expect(d.series[0].values.reduce((a, b) => a + b, 0)).toBe(4)
    expect(chartData({ head: ['d'], rows: [['2026-01-01'], ['2026-12-31']] }, model({ stat: 'timeline' })).labels).toHaveLength(12)
  })
  it('a distribution, a running total, a moving average, shares', () => {
    const t: DataTable = { head: ['x', 'v'], rows: ['1', '2', '3', '4'].map((x) => [x, x]) }
    expect(chartData(t, model({ stat: 'histogram', value: 'v' })).series[0].values.reduce((a, b) => a + b, 0)).toBe(4)
    // (numbers in the labels' column: named for the labels)
    expect(chartData(t, model({ stat: 'running', by: 'x' })).series[0].values).toEqual([1, 3, 6, 10])
    expect(chartData(t, model({ stat: 'moving', by: 'x', window: 2 })).series[0].values).toEqual([1, 1.5, 2.5, 3.5])
    expect(chartData(t, model({ stat: 'share', by: 'x' })).series[0].values).toEqual([10, 20, 30, 40])
  })
})

describe('chart analyses: the columns taken when none is named', () => {
  const nums: DataTable = { head: ['A', 'B', 'C'], rows: [['132', '33', '21']] }
  it('group: numbers only — each column one group (the heads), «Первый столбец» — the first column groups', () => {
    expect(chartData(nums, model({ stat: 'group' }))).toEqual({ labels: ['A', 'B', 'C'], series: [{ name: 'Сумма', values: [132, 33, 21] }] })
    expect(chartData(nums, model({ stat: 'group', labels: 'column' })).labels).toEqual(['132'])
    expect(chartData(T, model({ stat: 'group', labels: 'heads', agg: 'max' }))).toEqual({ labels: ['Часы'], series: [{ name: 'Максимум', values: [5] }] })
  })
  it('count, group and cross take a text column whose values repeat, not one of names each once', () => {
    expect(chartData(T, model({ stat: 'count' })).labels).toEqual(['готово', 'в работе'])
    expect(chartData(T, model({ stat: 'group', labels: 'column' })).labels).toEqual(['готово', 'в работе'])
    expect(chartData(T, model({ stat: 'cross', split: 'Задача' })).labels).toEqual(['готово', 'в работе'])
  })
  it('words take the column of the longest texts; dates and numbers are no words', () => {
    expect(chartData(T, model({ stat: 'words', top: 1 })).labels).toEqual(['ошибка', 'Другие'])
    expect(wordsOf('2026-01-05 12:30 v1.2')).toEqual([])
    // (no text in the table: each cell one word — numbers counted as they are written)
    const ns: DataTable = { head: ['A', 'B'], rows: [['132', '33'], ['132', '2']] }
    expect(chartData(ns, model({ stat: 'words' }))).toEqual({ labels: ['132', '33', '2'], series: [{ name: 'Упоминаний', values: [2, 1, 1] }] })
    expect(chartData(T, model({ stat: 'words', by: 'Часы' })).labels).toEqual(['2', '5', '1,5', 'нет'])
  })
  it('a histogram of every number of the table; all the same — one interval', () => {
    expect(chartData(nums, model({ stat: 'histogram' })).series[0].values.reduce((a, b) => a + b, 0)).toBe(3)
    expect(chartData({ head: ['v'], rows: [['5'], ['5']] }, model({ stat: 'histogram' }))).toEqual({ labels: ['5'], series: [{ name: 'Количество', values: [2] }] })
  })
})

describe('chart dates in the person’s own formats', () => {
  it('a timeline reads the formats it is given (the date component’s, the person’s own)', () => {
    const t: DataTable = { head: ['Когда'], rows: [['01/05/2026'], ['01/06/2026'], ['01/06/2026']] }
    expect(chartData(t, model({ stat: 'timeline' })).labels).toEqual([])
    const own = dayReader(searchFormats(['MM/dd/yyyy']))
    expect(chartData(t, model({ stat: 'timeline' }), own)).toEqual({ labels: ['05.01', '06.01'], series: [{ name: 'Строк', values: [1, 2] }] })
  })
})

describe('chart candles', () => {
  it('four series named as the prices make the candles, in any order', () => {
    const d = { labels: ['пн', 'вт'], series: [{ name: 'Закрытие', values: [12, 9] }, { name: 'Открытие', values: [10, 12] }, { name: 'Максимум', values: [13, 12.5] }, { name: 'Минимум', values: [9.5, 8] }] }
    expect(candlesOf(d).candles).toEqual([
      { open: 10, high: 13, low: 9.5, close: 12 },
      { open: 12, high: 12.5, low: 8, close: 9 },
    ])
  })
  it('one series — the closes: a candle from one close to the next', () => {
    expect(candlesOf({ labels: ['a', 'b', 'c'], series: [{ name: 'Курс', values: [90, 92, NaN] }] }).candles).toEqual([{ open: 90, high: 90, low: 90, close: 90 }, { open: 90, high: 92, low: 90, close: 92 }, undefined])
  })
  it('rows compared: a candle per label from the first row to the last, its wick over them all', () => {
    // (a table of numbers only: the heads the labels, a series per row)
    const t: DataTable = { head: ['A', 'B', 'C'], rows: [['20', '33', '21'], ['200', '30', '400'], ['50', '10', '90']] }
    expect(candlesOf(chartData(t, model({}))).candles).toEqual([
      { open: 20, high: 200, low: 20, close: 50 },
      { open: 33, high: 33, low: 10, close: 10 },
      { open: 21, high: 400, low: 21, close: 90 },
    ])
  })
  it('the four prices as the heads (no column of periods): a candle per row', () => {
    const t: DataTable = { head: ['Открытие', 'Максимум', 'Минимум', 'Закрытие'], rows: [['10', '13', '9', '12'], ['12', '12.5', '8', '9']] }
    expect(candlesOf(chartData(t, model({})))).toEqual({
      labels: ['Строка 1', 'Строка 2'],
      candles: [
        { open: 10, high: 13, low: 9, close: 12 },
        { open: 12, high: 12.5, low: 8, close: 9 },
      ],
    })
  })
  it('a candle is drawn as its wick and its body, coloured by the rise or the fall', () => {
    const s = drawChart('candle', { labels: ['a', 'b'], series: [{ name: 'c', values: [10, 8] }] }, false)
    expect(s.rects.map((r) => r.color)).toEqual(['var(--up-fg)', 'var(--up-fg)', 'var(--down-fg)', 'var(--down-fg)'])
  })
})

describe('chart types', () => {
  const d = { labels: ['a', 'b', 'c'], series: [{ name: 'x', values: [1, -2, 3] }, { name: 'y', values: [2, 2, NaN] }] }
  it('every type draws its data and draws nothing of none', () => {
    for (const t of CHART_TYPES) {
      const s = drawChart(t.id, d, false)
      expect(s.rects.length + s.shapes.length + s.dots.length, t.id).toBeGreaterThan(0)
      for (const r of s.rects) expect(Number.isFinite(r.x) && Number.isFinite(r.y) && r.h >= 0, t.id).toBe(true)
      const none = drawChart(t.id, { labels: [], series: [] }, false)
      expect(none.rects.length + none.dots.length, t.id).toBe(0)
    }
  })
  it('a waterfall ends with each series’ total', () => {
    expect(drawChart('waterfall', d, false).rects.filter((r) => r.tip.startsWith('Итого')).map((r) => r.tip)).toEqual(['Итого · x: 2', 'Итого · y: 4'])
    expect(drawChart('waterfall', { labels: d.labels, series: [d.series[0]] }, false).rects.at(-1)?.tip).toBe('Итого: 2')
  })
  it('no type leaves a series out: the last series changed — the drawing changes', () => {
    const three = { labels: ['a', 'b', 'c'], series: [{ name: 'x', values: [1, 2, 3] }, { name: 'y', values: [4, 5, 6] }, { name: 'z', values: [7, 8, 9] }] }
    const moved = { ...three, series: [...three.series.slice(0, 2), { name: 'z', values: [2, 9, 4] }] }
    for (const t of CHART_TYPES) expect(JSON.stringify(drawChart(t.id, moved, false)), t.id).not.toBe(JSON.stringify(drawChart(t.id, three, false)))
  })
  it('a pie, a ring, a funnel of several series: one per series, its name over it', () => {
    for (const type of ['pie', 'donut', 'funnel'] as const) {
      const s = drawChart(type, d, false)
      expect(s.texts.filter((x) => x.kind === 'label').map((x) => x.text), type).toEqual(expect.arrayContaining(['x', 'y']))
    }
  })
})
