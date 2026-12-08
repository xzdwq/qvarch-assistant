import { describe, expect, it } from 'vitest'
import { docGraph } from '../../src/notebook/domain/graph/docGraph'
import { workRows } from '../../src/notebook/blocks/work/model'

const edges = (text: string) => docGraph(text).map((e) => `${e.type} ${e.kind} ${e.name}`)

describe('the graph of properties, embeds and collections', () => {
  it('a property value is shared; a note named in one is a link; dates and tags are not values', () => {
    const text = ['---', 'status: В работе', 'owner: "[[Анна]]"', 'due: 2026-12-10', 'done: false', 'tags: [пример]', 'labels: [a, b]', '---', 'Текст'].join('\n')
    const e = edges(text)
    expect(e).toContain('has prop status=в работе')
    expect(e).toContain('links note анна')
    expect(e).toContain('has prop labels=a')
    expect(e).toContain('has prop labels=b')
    expect(e).toContain('tagged tag пример')
    expect(e.some((x) => x.includes('due='))).toBe(false)
    expect(e.some((x) => x.includes('done='))).toBe(false)
  })
  it('another note shown in this one is an edge to it', () => {
    const e = edges('До\n![[Новый отчёт#Шаги]]\n![[Тёмная тема.md]]\n![[pic.png]]')
    expect(e).toContain('embeds note новый отчёт')
    expect(e).toContain('embeds note тёмная тема')
    expect(e.filter((x) => x.startsWith('embeds'))).toHaveLength(2)
  })
  it('a collection names the tags and values it gathers by', () => {
    const e = edges('```notes\ntag: пример\nwhere: status = готово\nwhere: due <= today\n```')
    expect(e).toContain('mentions tag пример')
    expect(e).toContain('mentions prop status=готово')
    expect(e.some((x) => x.includes('due'))).toBe(false)
  })
})

describe('the work report exported', () => {
  it('a row per event: its day, kind, title, task, times, length', () => {
    const t = (h: number, m: number) => new Date(2026, 11, 8, h, m).getTime()
    const rows = workRows(
      { days: [{ day: '2026-12-08', total: 0, items: [{ id: '1', kind: 'task', label: 'Отчёт', task: 'KEY-1', start: t(9, 0), end: t(10, 35) }] }], byKind: [], total: 0 },
      (k) => (k === 'task' ? 'Задача' : k),
      (ms) => new Date(ms).toTimeString().slice(0, 5),
    )
    expect(rows).toEqual([['08.12.2026', 'Задача', 'Отчёт', 'KEY-1', '09:00', '10:35', '1:35']])
  })
})
