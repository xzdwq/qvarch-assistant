import { describe, expect, it } from 'vitest'
import { THING_KINDS } from '../../src/shared/things/things'
import { THING_SOURCES } from '../../src/main/things/sources'
import type { ThingHost } from '../../src/main/things/thingSource'
import { ChatTitles } from '../../src/main/transport/chatTitles'
import { emptyHttpDoc, type HttpRequest } from '../../src/shared/http'
import type { Entry, LocalTask } from '../../src/shared/types'
import type { JiraIssue } from '../../src/shared/jira'
import type { ChatRoom } from '../../src/shared/transport/chat'

const request = (more: Partial<HttpRequest>): HttpRequest => ({
  id: 'r1', type: 'request', name: 'Экспорт', method: 'POST', url: 'https://example.com/export', params: [], headers: [], auth: { type: 'none' } as HttpRequest['auth'], body: { type: 'none' } as unknown as HttpRequest['body'], pre: { requests: [], script: '' }, post: '', ...more,
})
/** An app of nothing but what a test puts in it. */
function host(o: { entries?: Record<string, Entry[]>; tasks?: LocalTask[]; issues?: JiraIssue[]; items?: ReturnType<typeof emptyHttpDoc>['items'] }): ThingHost {
  return {
    store: {
      listDays: () => Object.keys(o.entries ?? {}),
      peek: (day) => (o.entries?.[day] ? { day, calls: [], notes: [], entries: o.entries[day] } : undefined),
      tasks: () => o.tasks ?? [],
      onDirty: () => undefined,
      onTasks: () => undefined,
    },
    jira: { all: () => o.issues ?? [], onIssues: () => undefined },
    http: { load: () => ({ ...emptyHttpDoc(), items: o.items ?? [] }), onSaved: () => undefined },
    chats: { list: () => [], onChange: () => undefined },
  }
}
const ties = (t: { edges: Array<{ kind: string; name: string }> }) => t.edges.map((e) => `${e.kind} ${e.name}`)

describe('the sources of things', () => {
  it('every kind has its source and every source its kind (the notebook’s own ones apart)', () => {
    expect(Object.keys(THING_SOURCES).sort()).toEqual(THING_KINDS.filter((k) => !k.file).map((k) => k.id).sort())
  })

  it('a time block: its day, its task, the addresses it names; a meeting is one too', () => {
    const at = new Date(2026, 11, 8, 9).getTime()
    const h = host({
      entries: {
        '2026-12-08': [
          { id: 'e1', start: at, end: at + 1, kind: 'task', label: 'Экспорт', description: 'смотрел https://example.com/export?token=1', task: { key: 'ABC-12', summary: 'Экспорт отчёта' }, source: 'manual' as Entry['source'] },
          { id: 'e2', start: at, end: at + 1, kind: 'meeting', label: 'Созвон', source: 'manual' as Entry['source'], outlook: { id: 'o', sig: '' } },
        ],
      },
    })
    expect(THING_SOURCES.entry.batches(h)).toEqual(['2026-12-08'])
    const [a, b] = THING_SOURCES.entry.read(h, '2026-12-08')
    expect(a).toMatchObject({ id: 'entry:2026-12-08/e1', title: 'Экспорт', at })
    expect(ties(a)).toEqual(expect.arrayContaining(['jira ABC-12', 'endpoint /export', 'host example.com']))
    expect(b).toMatchObject({ id: 'entry:2026-12-08/e2', title: 'Созвон' })
    expect(THING_SOURCES.entry.read(h, '2026-12-09')).toEqual([])
  })

  it('what a description hides, the parameters of its addresses are not kept', () => {
    const e: Entry = { id: 'e', start: 1, end: 2, kind: 'task', label: 'Разбор', source: 'manual' as Entry['source'], description: 'важное https://example.com/a?token=secret1 дальше\n```http hide\nAuthorization: secret2\n```' }
    const [t] = THING_SOURCES.entry.read(host({ entries: { d: [e] } }), 'd')
    expect(JSON.stringify(t)).not.toContain('secret')
    expect(t.words).toContain('важное https://example.com/a дальше')
  })
  it('a request named by an address keeps nothing after its path, however it is written', () => {
    const names = ['example.com?token=secret', '{{base}}?token=secret', 'https://example.com/x#access_token=secret', 'GET {{ base }}/y?a=1&token=secret', 'token=1&key=secret']
    const list = THING_SOURCES.http.read(host({ items: names.map((name, i) => request({ id: `r${i}`, name })) }), 'all')
    expect(JSON.stringify(list)).not.toContain('secret')
    expect(THING_SOURCES.http.read(host({ items: [request({ name: 'Готово? Да, C#' })] }), 'all')[0].title).toBe('Готово? Да, C#')
  })

  it('tasks: the own ones and Jira’s, a parent and the links of a description', () => {
    const h = host({
      tasks: [{ id: 't', key: 'Q-7', title: 'Проверить', description: 'см. [[Работа/План]] и https://example.com/export', status: 'todo', created: 5 }],
      issues: [
        { key: 'ABC-12', summary: 'Экспорт отчёта', status: 'Открыта', category: 'new' as JiraIssue['category'], project: { key: 'ABC', name: 'Проект' }, type: 'Task', mine: true, updated: 7, labels: ['отчёты'], parent: { key: 'ABC-1', summary: 'Отчёты' } },
      ],
    })
    expect(THING_SOURCES.task.batches(h)).toEqual(['own', 'jira'])
    const [own] = THING_SOURCES.task.read(h, 'own')
    expect(own).toMatchObject({ id: 'task:Q-7', title: 'Q-7 Проверить', at: 5 })
    expect(ties(own)).toEqual(expect.arrayContaining(['note работа/план', 'endpoint /export']))
    const [issue] = THING_SOURCES.task.read(h, 'jira')
    expect(issue).toMatchObject({ id: 'task:ABC-12', title: 'ABC-12 Экспорт отчёта', at: 7 })
    expect(issue.words).toContain('отчёты')
    expect(ties(issue)).toEqual(['jira ABC-1'])
  })

  it('requests: the address, what runs before, the folder — and nothing secret anywhere', () => {
    const kv = { id: 'k', key: 'X-Key', value: 'secret', on: true } as unknown as HttpRequest['headers'][number]
    const h = host({
      items: [
        {
          id: 'f', type: 'folder', name: 'Отчёты', headers: [kv],
          children: [
            request({ url: 'https://user:secret@example.com/export?token=secret', name: 'https://example.com/export?token=secret', params: [kv], headers: [kv], auth: { type: 'bearer', token: 'secret' } as unknown as HttpRequest['auth'], body: { type: 'json', text: '{"a":"secret"}' } as unknown as HttpRequest['body'], pre: { requests: ['r2'], script: 'secret' }, post: 'secret' }),
            request({ id: 'r2', name: '', method: 'GET', url: '{{base}}/login' }),
          ],
        },
      ],
    })
    const list = THING_SOURCES.http.read(h, 'all')
    expect(JSON.stringify(list)).not.toContain('secret')
    expect(list.map((t) => [t.id, t.title])).toEqual([
      ['http:f', 'Отчёты'],
      ['http:r1', 'https://example.com/export'],
      ['http:r2', 'GET /login'],
    ])
    expect(ties(list[1])).toEqual(expect.arrayContaining(['endpoint /export', 'host example.com', 'http r2', 'http f']))
    expect(list[1].words).toContain('POST /export')
  })
})

describe('the chats’ titles', () => {
  const room = (id: string, title: string, more: Partial<ChatRoom> = {}): ChatRoom => ({ id, title, members: [], lastSeq: 0, readSeq: 0, createdAt: 3, ...more })
  it('the server’s and the local ones, no comments; told of a change, nothing read from the disk again', () => {
    let reads = 0
    const local = { list: () => (reads++, [{ id: 'local-1', title: 'Свой', agents: [], messages: [], readSeq: 0, createdAt: 4 }]) }
    const cache = { load: () => ({ rooms: [room('room-1', 'Общий'), room('room-2', 'Комментарий', { doc: 'd', anchor: { start: '', end: '', quote: '' } })], messages: {} }) }
    const chats = new ChatTitles(local, cache as never)
    let told = 0
    chats.onChange(() => told++)
    expect(chats.list()).toEqual([{ id: 'local-1', title: 'Свой', at: 4 }, { id: 'room-1', title: 'Общий', at: 3 }])
    chats.localSaved({ id: 'local-2', title: 'Второй', agents: [], messages: [], readSeq: 0, createdAt: 9 })
    chats.localDropped('local-1')
    chats.roomsSaved([room('room-1', 'Общий 2')])
    expect(chats.list().map((c) => c.title)).toEqual(['Второй', 'Общий 2'])
    expect(told).toBe(3)
    expect(reads).toBe(1)
  })
  it('the list the window has read is taken as it is: the files are not read a second time, a saving reads none', () => {
    let reads = 0
    const chats = new ChatTitles({ list: () => (reads++, []) }, { load: () => null })
    const chat = { id: 'local-1', title: 'Свой', agents: [], messages: [], readSeq: 0, createdAt: 4 }
    chats.localSaved(chat)
    expect(reads).toBe(0)
    chats.localRead([chat])
    expect(chats.list()).toEqual([{ id: 'local-1', title: 'Свой', at: 4 }])
    expect(reads).toBe(0)
  })
})
