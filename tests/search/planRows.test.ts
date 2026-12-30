import { describe, expect, it } from 'vitest'
import { APP_ACTIONS, appAction } from '../../src/renderer/src/app/search/actions/appActions'
import { APP_FEATURES, FEATURE_GRAPH } from '../../src/renderer/src/app/search/features/appFeatures'
import type { Plan } from '../../src/shared/actions/action'
import { askedOf, lineGroups } from '../../src/shared/search/lineGroups'
import { actionRow, askTitle, givenGroup, givenOf, planAsk, planGroups, planLabel, planRow, spokenGroups, sureGroup, valueGroup, type ActionBench } from '../../src/shared/search/planRows'
import { askFor, resultGroups, type SearchGroup, type SearchRow } from '../../src/shared/search/rows'
import { folderOfRow, seenRows } from '../../src/shared/search/tree'

const bench: ActionBench = { all: APP_ACTIONS, get: appAction, now: (id) => (id === 'look.scheme' ? 'dark' : undefined) }
const titles = (g: SearchGroup | undefined): string[] => g?.rows.map((r) => r.title) ?? []
const planOf = (r: SearchRow | undefined): Plan | undefined => (r?.pick.do === 'plan' ? r.pick.plan : undefined)
const row = (id: string, text = '') => actionRow(id, [], bench, { key: `action:${id}`, place: '', text })!

describe('an action as a row', () => {
  it('needing nothing — done; needing a value — asks for it; its label goes on with it', () => {
    expect(planOf(row('notebook.new'))).toEqual([{ do: 'notebook.new', with: {} }])
    expect(row('browser.open').pick).toEqual({ do: 'label' })
    expect(row('browser.open').label!.plan).toEqual([{ do: 'browser.open', with: {} }])
  })
  it('a setting: its variants in the row, the one set marked, the next one offered — or the one named', () => {
    const r = row('look.scheme', 'тема')
    expect(r.choices!.map((c) => [c.title, !!c.on])).toEqual([['Тёмная', true], ['Светлая', false], ['Как в Windows', false]])
    expect(r.start).toBe(1)
    expect(planOf({ ...r, pick: r.choices![1].pick })).toEqual([{ do: 'look.scheme', with: { value: 'light' } }])
    expect(row('look.scheme', 'тёмная').start).toBe(0)
    expect(row('look.mono').choices!.map((c) => c.title)).toEqual(['Включить', 'Выключить'])
    expect(row('look.accent').choices![0].cssVar).toMatch(/^--/)
  })
  it('found inside a label — given its value', () => {
    const r = actionRow('notebook.taskNote', [{ id: 'task:ABC-12', title: 'x', icon: 'x' }], bench, { key: 'k', place: '', text: '' })!
    expect(planOf(r)).toEqual([{ do: 'notebook.taskNote', with: { task: 'ABC-12' } }])
  })
})

describe('what goes on from a row is said, and only then', () => {
  it('a step more to give or to do — a label; nothing after it — none', () => {
    for (const id of ['notebook.new', 'browser.open', 'work.newTask', 'http.newRequest']) expect(row(id).label, id).toBeTruthy()
    for (const id of ['work.stopRecord', 'shell.reload', 'terminal.newShell']) expect(row(id).label, id).toBeUndefined()
    // (a variant picked: the setting is set, that is all)
    expect(planGroups([{ do: 'look.scheme', with: {} }], '', bench)[0].rows.every((r) => !r.label)).toBe(true)
  })
})

describe('an example typed', () => {
  it('is counted first of all; its answer is what is typed on with', () => {
    const v = valueGroup('1000 + 15%', bench)!
    expect(v.first).toBe(true)
    expect(titles(v.group)[0].replace(/\u00a0/g, ' ')).toBe('1000 + 15% = 1 150')
    expect(v.group.rows[0]).toMatchObject({ fill: '1150', verb: 'скопировать ответ' })
    expect(v.group.rows[0].label).toBeUndefined()
    expect(planOf(v.group.rows[0])).toEqual([{ do: 'tools.count', with: { expression: '1000 + 15%' } }])
  })
  it('one with no answer says why; a date, a key are not examples', () => {
    expect(valueGroup('5/0', bench)!.group.rows[0]).toMatchObject({ title: '5/0 — на ноль делить нельзя' })
    expect(valueGroup('5/0', bench)!.group.rows[0].fill).toBeUndefined()
    expect(valueGroup('2026-12-30', bench)).toBeUndefined()
    expect(valueGroup('ABC-12', bench)!.group.rows.some((r) => planOf(r)?.[0].do === 'tools.count')).toBe(false)
  })
  it('asked by its name: «калькулятор 2+2», «сколько будет 15% от 2000», inside the calculator', () => {
    expect(titles(spokenGroups('калькулятор 2+2', bench).exact)).toEqual(['2+2 = 4'])
    expect(titles(spokenGroups('сколько будет 15% от 2000', bench).exact)).toEqual(['15% от 2000 = 300'])
    expect(titles(planGroups([{ do: 'tools.count', with: {} }], '7*6', bench)[0])).toEqual(['7*6 = 42'])
  })
})

describe('a value typed', () => {
  it('«example.com проверка»: opened and watched, the opening put in by itself', () => {
    const v = valueGroup('example.com проверка', bench)!
    expect(v).toMatchObject({ first: true, group: { title: 'адрес: example.com' } })
    expect(titles(v.group)).toEqual(['Открыть example.com → Следить за ошибками страницы'])
  })
  it('alone — all that takes it, the opening first; words that name nothing change nothing', () => {
    for (const q of ['example.com', 'example.com ывапролд']) expect(titles(valueGroup(q, bench)!.group)[0], q).toBe('Открыть example.com')
    expect(titles(valueGroup('example.com', bench)!.group)).toContain('Новый HTTP-запрос: example.com')
  })
  it('a task: itself first, then what can be done', () => {
    expect(valueGroup('ABC-12', bench)).toMatchObject({ first: false, group: { rows: [{ title: 'Новая заметка по задаче ABC-12' }, { title: 'Начать запись времени по ABC-12' }] } })
    expect(valueGroup('план', bench)).toBeUndefined()
  })
  it('an emoji alone is asked about as a sign', () => {
    expect(askFor('😀', [])).toEqual({ query: '', within: ['emoji:😀'] })
    expect(titles(valueGroup('😀', bench)!.group)).toEqual(['Новая заметка с 😀', 'Скопировать 😀'])
  })
  it('a label that is a value: what can be done with it', () => {
    const l = { id: 'emoji:😀', title: '😀', icon: 'x' }
    expect(givenOf(l)).toEqual({ type: 'emoji', value: '😀' })
    expect(titles(givenGroup([l], '', bench))).toEqual(['Новая заметка с 😀', 'Скопировать 😀'])
    expect(titles(givenGroup([l], 'скопировать', bench))).toEqual(['Скопировать 😀'])
    expect(givenOf({ id: 'section:browser', title: '', icon: '' })).toBeUndefined()
    expect(givenOf(planLabel([{ do: 'notebook.new', with: {} }], appAction))).toBeUndefined()
  })
})

describe('an action and its value said together', () => {
  it('«Новая заметка План» — named so at once; «тема светлая», «скругление панелей 8» — set', () => {
    expect(planOf(spokenGroups('Новая заметка  План релиза', bench).exact!.rows[0])).toEqual([{ do: 'notebook.new', with: { name: 'План релиза' } }])
    expect(planOf(spokenGroups('создать задачу Проверить отчёт', bench).exact!.rows[0])).toEqual([{ do: 'work.newTask', with: { title: 'Проверить отчёт' } }])
    expect(planOf(spokenGroups('тема светлая', bench).exact!.rows[0])).toEqual([{ do: 'look.scheme', with: { value: 'light' } }])
    expect(planOf(spokenGroups('скругление панелей 8', bench).exact!.rows[0])).toEqual([{ do: 'look.radius', with: { value: 8 } }])
    expect(spokenGroups('скругление панелей 99', bench)).toEqual({})
  })
  it('called shorter than its title', () => {
    expect(planOf(spokenGroups('новая папка Черновики', bench).exact!.rows[0])).toEqual([{ do: 'notebook.newFolder', with: { name: 'Черновики' } }])
    expect(planOf(spokenGroups('новый чат Отчёт', bench).exact!.rows[0])).toEqual([{ do: 'agent.newChat', with: { title: 'Отчёт' } }])
  })
  it('one word many share — what each section makes, under everything else; a component’s word — nothing', () => {
    const { exact, loose } = spokenGroups('создать План', bench)
    expect(exact).toBeUndefined()
    expect(titles(loose)).toEqual(expect.arrayContaining(['Новая заметка: План', 'Новая задача: План', 'Новый HTTP-запрос: План']))
    expect(spokenGroups('создать задачу', bench)).toEqual({})
    expect(spokenGroups('план релиза', bench)).toEqual({})
    expect(spokenGroups('заметки', bench)).toEqual({})
  })
})

describe('the settings and the actions of every section', () => {
  const exact = (q: string) => titles(spokenGroups(q, bench).exact)
  const loose = (q: string) => titles(spokenGroups(q, bench).loose)
  it('named with a value — set at once', () => {
    expect(exact('масштаб окна 120')).toEqual(['Масштаб окна: 120 %'])
    expect(loose('масштаб 120')).toEqual(['Масштаб окна: 120 %'])
    expect(exact('опрос созвонов 5')).toEqual(['Опрос созвонов: 5 сек'])
    expect(exact('опрос созвонов 500')).toEqual([])
    expect(exact('начать запись разбор почты')).toEqual(['Начать запись времени: разбор почты'])
    expect(exact('заметка дня 01.02.2026')).toEqual(['Заметка дня 01.02.2026'])
  })
  it('the scale asked for is the window’s, the time’s recording — before the settings that mention it', () => {
    const first = (q: string) => FEATURE_GRAPH.find(q).map((x) => x.feature.id).find((id) => id.startsWith('action:'))
    expect(first('масштаб')).toBe('action:ui.zoom')
    expect(first('начать запись')).toBe('action:work.record')
    expect(first('обновить')).toBe('action:shell.reload')
  })
  it('a request held to is offered to be sent', () => {
    expect(titles(givenGroup([{ id: 'http:r1', title: 'Список', icon: 'api' }], '', bench))).toContain('Отправить запрос')
  })
})

describe('a chain put together step by step', () => {
  const open: Plan = [{ do: 'browser.open', with: { url: 'https://example.com' } }]
  it('what is needed is asked, given by what is typed', () => {
    const plan: Plan = [{ do: 'browser.open', with: {} }]
    expect(planAsk(plan, bench)).toMatchObject({ name: 'url', type: 'url' })
    expect(askTitle(plan, bench)).toBe('Адрес')
    expect(planGroups(plan, '', bench)).toEqual([])
    expect(planGroups(plan, 'не адрес', bench)).toEqual([])
    expect(planOf(planGroups(plan, 'example.com', bench)[0].rows[0])).toEqual(open)
    expect(askTitle([{ do: 'look.radius', with: {} }], bench)).toBe('Скругление панелей, 0–14 px')
  })
  it('complete — done as it is, or gone on with what takes its result only', () => {
    const [run, next] = planGroups(open, '', bench)
    expect(planOf(run.rows[0])).toEqual(open)
    expect(next.rows.map((r) => r.label!.plan!.at(-1)!.do)).toEqual(['browser.showTab', 'check.watch'])
    expect(planOf(next.rows[1])).toEqual([...open, { do: 'check.watch', with: { tab: { from: 0 } } }])
    expect(planGroups(open, 'ошибки', bench).map((g) => g.key)).toEqual(['next'])
    expect(askTitle(open, bench)).toBe('Что дальше')
  })
  it('words typed after it are its text', () => {
    const plan: Plan = [{ do: 'notebook.new', with: {} }]
    expect(planOf(planGroups(plan, 'План', bench)[0].rows[0])).toEqual([{ do: 'notebook.new', with: { name: 'План' } }])
  })
  it('its variants are rows, found by their words', () => {
    const plan: Plan = [{ do: 'look.scheme', with: {} }]
    expect(planGroups(plan, '', bench)[0].rows.map((r) => r.title)).toEqual(['Тёмная', 'Светлая', 'Как в Windows'])
    expect(planGroups(plan, 'ночная', bench)[0].rows.map((r) => r.title)).toEqual(['Тёмная'])
  })
  it('a risky one is said whole before it is done', () => {
    expect(sureGroup(open, bench).rows[0]).toMatchObject({ title: 'Открыть example.com', pick: { do: 'plan', plan: open, sure: true } })
    expect(planRow(open, bench).pick).toEqual({ do: 'plan', plan: open })
  })
})

describe('the line’s groups', () => {
  const g = (key: string, ...keys: string[]): SearchGroup => ({ key, title: key, rows: keys.map((k) => ({ key: k, icon: '', title: k, hint: '', place: '', pick: { do: 'label' } })) })
  it('what lives in the function named stands right under it; the loose and the live — last; each row once', () => {
    const got = lineGroups({ found: [g('features', 'a'), g('note', 'n')], homes: { of: 'section:x', groups: [g('bookmarks', 'b')] }, value: g('value', 'v'), loose: g('loose', 'l'), exact: g('spoken', 'n'), live: [g('pages', 'p', 'a')] }, [])
    expect(got.map((x) => [x.key, x.rows.length])).toEqual([['spoken', 1], ['features', 1], ['bookmarks', 1], ['value', 1], ['loose', 1], ['pages', 1]])
    expect(lineGroups({ found: [g('note', 'n')], homes: { of: 'section:x', groups: [g('bookmarks', 'b')] }, value: g('value', 'v'), valueFirst: true }, []).map((x) => x.key)).toEqual(['value', 'bookmarks', 'note'])
    // (the function itself, what lives in it, the other functions)
    expect(lineGroups({ found: [g('features', 'section:x', 'y')], homes: { of: 'section:x', groups: [g('bookmarks', 'b')] } }, []).map((x) => x.rows[0].key)).toEqual(['section:x', 'b', 'y'])
  })
  it('the actions found: first when named better, else under the functions', () => {
    const f = FEATURE_GRAPH.get('action:notebook.new')!
    const hit = { ...f, place: '' }
    const action = (h: { id: string }) => row(h.id.slice('action:'.length))
    const features = { hits: [{ ...FEATURE_GRAPH.get('section:notebook')!, place: '' }], more: 0 }
    const keys = (first: boolean) => resultGroups({ groups: [], features, actions: { hits: [hit], more: 0, ...(first ? { first: true as const } : {}) } }, [], action).map((x) => x.key)
    expect(keys(true)).toEqual(['actions', 'features'])
    expect(keys(false)).toEqual(['features', 'actions'])
  })
  it('what a query asks of a function named in it', () => {
    const browser = APP_FEATURES.find((f) => f.id === 'section:browser')!
    expect(askedOf(browser, 'Браузер')).toBe('')
    expect(askedOf(browser, 'брау')).toBe('')
    expect(askedOf(browser, 'браузер Моё слово')).toBe('Моё слово')
    expect(askedOf(browser, ',hfepth')).toBe('')
    expect(askedOf(browser, 'браузерный')).toBeUndefined()
    expect(askedOf(browser, 'план')).toBeUndefined()
  })
})

describe('rows that are a tree', () => {
  const r = (key: string, depth: number, folder = false): SearchRow => ({ key, icon: '', title: key, hint: '', place: '', pick: { do: 'fold' }, depth, folder })
  const tree = [r('a', 0, true), r('a1', 1), r('a2', 1, true), r('a21', 2), r('a3', 1), r('b', 0), r('c', 0, true)]
  const seen = (...open: string[]) => seenRows(tree, new Set(open)).map((x) => x.key)
  it('a shut folder hides all inside it, whatever is opened there', () => {
    expect(seen()).toEqual(['a', 'b', 'c'])
    expect(seen('a2')).toEqual(['a', 'b', 'c'])
    expect(seen('a')).toEqual(['a', 'a1', 'a2', 'a3', 'b', 'c'])
    expect(seen('a', 'a2', 'c')).toEqual(tree.map((x) => x.key))
  })
  it('the folder a row is in', () => {
    expect(folderOfRow(tree, 'a21')?.key).toBe('a2')
    expect(folderOfRow(tree, 'a3')?.key).toBe('a')
    expect(folderOfRow(tree, 'b')).toBeUndefined()
  })
})
