import { noteForAgent } from '../../shared/agent/contextPack'
import { DOC_MEMORY_MAX } from '../../shared/agent/docAi'
import type { AgentProfile } from '../../shared/agent/profiles'
import { mayUse, turnScope, type TurnRequest } from '../../shared/agent/turn'
import { clipText } from '../../shared/agent/clip'
import { offsetArg } from '../tools/toolArgs'
import { filterForScope, inArea, TOOL_AREAS } from '../../shared/agent/toolPolicy'
import { findTools, loadedText, toolsToLoad } from '../../shared/agent/toolFinder'
import { linksIn, sectionOf, withSection, type NoteLinkRef } from '../../shared/notebook/links'
import { sharedDocOf } from '../../shared/transport/space'
import { filesOf, resolveWiki, type VaultNode } from '../../shared/vault'
import type { GraphReason, RelatedNote } from '../../shared/notebook/graph'
import type { KbHit } from '../vault/graphStore'
import { kbTools } from '../tools/kbTools'
import { chatTools } from './chatTools'
import { applyEdits, editsOf, TEXT_EDIT_PROPS, TEXT_EDITS_PROP } from '../../shared/agent/textEdits'
import type { McpTool } from '../mcp'
import { noteArg } from '../tools/toolArgs'

/**
 * The tools of one agent's turn: the app's tools (MCP's) and the turn's own — the note the chat is in, its links,
 * the search, the discussion's earlier part, a section of the note, a folder of its work. Which of them the agent
 * gets — by who called it (its owner: all; anyone else: reading and the shared note).
 */
/** The turn's document now: the chat's at the start, or the note bound to the chat during the turn (chat_doc). */
export interface TurnDoc {
  path?: string
}

export interface TurnToolsCtx {
  req: TurnRequest
  /** The turn's document (changed by chat_doc: a panel chat's new note becomes it at once). */
  turnDoc: TurnDoc
  profile: AgentProfile
  base: McpTool[]
  tree: () => VaultNode[]
  /** The knowledge base's pieces matching a query (the index), best first. */
  kb: (q: string, limit: number) => KbHit[]
  /** The notes the graph finds for a query (`#тег`, a table, a request…), with why. */
  graph: (q: string) => Map<string, GraphReason[]>
  /** The notes related to one (the notebook's graph): links here and from here, shared tags, tables, requests. */
  related: (path: string) => RelatedNote[]
  mkdir: (dir: string, name: string) => string
  /** The window does it (the notes live there): read, write, refresh. */
  ui: <T>(op: string, args: Record<string, unknown>) => Promise<T>
  /** The tools the agent loaded this turn (`tools_load`). */
  loaded?: Set<string>
  /** Every tool of the turn (what `tools_find` looks through). */
  catalog?: () => readonly McpTool[]
}

const str = (v: unknown, name: string, max = 200_000): string => {
  if (typeof v !== 'string' || !v.trim()) throw new Error(`Нужен параметр ${name}`)
  return v.slice(0, max)
}
const noteTitle = (path: string) => (path.split('/').pop() ?? path).replace(/\.md$/i, '')
const cut = (s: string) => clipText(s)

export function turnTools(c: TurnToolsCtx): McpTool[] {
  const docPath = () => c.turnDoc.path
  /** The memory's version this turn saw (its own rewrite — the next one's). */
  let memoryBase = c.req.memory?.memory?.at ?? 0
  const read = (path: string) => c.ui<string>('read', { path })
  /** A link as the model gave it (written as in the note, or just a note's name). */
  const parse = (s: string): NoteLinkRef => linksIn(s)[0] ?? { kind: 'note', raw: s, target: s.replace(/^\[\[|\]\]$/g, '') }

  /** What a link points to, read (a note, a part of it, a shared note, a task, an event, a file). */
  async function openLink(raw: string): Promise<string> {
    const known = c.req.links.find((l) => l.raw === raw || l.raw.includes(raw))
    const l = parse(known?.raw ?? raw)
    switch (l.kind) {
      case 'note': {
        const path = resolveWiki(l.target, filesOf(c.tree()))
        if (!path) return `Заметки «${l.target}» нет`
        const text = noteForAgent(await read(path))
        return cut(l.section ? (sectionOf(text, l.section) ?? `Раздела «${l.section}» нет. Заметка ${path}:\n${text}`) : `Заметка ${path}:\n${text}`)
      }
      case 'doc': {
        // (had here — read; a link with a code — joined first, as its owner would by a click)
        const path = await c.ui<string>('docLink', { url: l.target })
        return cut(`Общая заметка ${path}:\n${noteForAgent(await read(path))}`)
      }
      case 'jira':
      case 'event':
        return known?.full ?? known?.says ?? 'Нет данных'
      case 'file':
        return `Файл ${l.target} (содержимое файлов-картинок и записей не читается)`
      case 'chat':
        // (another chat of the owner's: read for the owner's own turns only — never for someone else's call)
        return c.req.caller === 'owner' ? cut(await c.ui<string>('chatRead', { url: l.target })) : 'Чужие чаты владельца по чужой просьбе не читаются'
      case 'web':
        return `Внешняя ссылка ${l.target}${c.req.caller === 'owner' ? ' — открыть можно через browser_open' : ''}`
    }
  }

  /** The note the chat is in, to change (someone else's call: only a shared one — the owner's own notes stay as they are). */
  async function docToWrite(): Promise<{ path: string; text: string }> {
    const path = docPath()
    if (!path) throw new Error('Чат без документа — создай заметку (note_create) и привяжи её к чату (chat_doc)')
    const text = await read(path)
    if (c.req.caller !== 'owner' && !sharedDocOf(text)) throw new Error('Писать в личную заметку владельца по чужой просьбе нельзя — ответь в чат')
    return { path, text }
  }

  const own: McpTool[] = [
    {
      name: 'doc_read',
      access: 'read',
      description: 'Текущий документ (в котором идёт обсуждение), свежий текст; длинный — частями (offset — откуда).',
      inputSchema: { type: 'object', properties: { offset: { type: 'number' } } },
      run: async (a) => {
        const path = docPath()
        return path ? clipText(noteForAgent(await read(path)), offsetArg(a.offset)) : 'Чат без документа'
      },
    },
    {
      name: 'link_read',
      access: 'read',
      description: 'Открыть ссылку из документа или чата: [[Заметка]], [[Заметка#Раздел]], общую заметку, задачу Jira (с описанием), событие, файл. link — ссылка как написана или имя заметки.',
      inputSchema: { type: 'object', properties: { link: { type: 'string' } }, required: ['link'] },
      run: (a) => openLink(str(a.link, 'link', 2000)),
    },
    // the knowledge base: found by references, read by lines, related by the graph
    ...kbTools({ profile: c.profile, tree: c.tree, kb: c.kb, graph: c.graph, related: c.related, read, docPath: c.req.doc?.path }),
    {
      name: 'chat_history',
      access: 'read',
      description: 'Более ранние сообщения обсуждения (которые не вошли в контекст): count — сколько, skip — сколько последних пропустить.',
      inputSchema: { type: 'object', properties: { count: { type: 'number' }, skip: { type: 'number' } } },
      run: async (a) => {
        const before = c.req.messages.slice(0, c.req.question)
        const skip = Math.max(0, Number(a.skip) || 0)
        const count = Math.min(200, Math.max(1, Number(a.count) || 50))
        const part = before.slice(Math.max(0, before.length - skip - count), before.length - skip)
        return part.length ? cut(part.map((m) => `${m.name}: ${m.text}${m.attach ? `\n  ${m.attach}` : ''}`).join('\n')) : 'Раньше сообщений нет'
      },
    },
    {
      name: 'doc_section',
      access: 'doc',
      description: 'Записать в текущий документ раздел «## heading»: заменить его текст, если раздел есть, иначе добавить в конец. Пиши свои результаты в свой раздел.',
      inputSchema: { type: 'object', properties: { heading: { type: 'string' }, text: { type: 'string' } }, required: ['heading', 'text'] },
      run: async (a) => {
        const heading = str(a.heading, 'heading', 200).replace(/^#+\s*/, '').trim()
        const body = str(a.text, 'text')
        const { path, text } = await docToWrite()
        // (spliced by lines: no `$` patterns of String.replace, code fences and the heading's level respected)
        const { text: next, updated } = withSection(text, heading, body)
        await c.ui('write', { path, text: next })
        return `${updated ? 'Обновлён' : 'Добавлен'} раздел «${heading}» в ${path} — ссылка на него: [[${noteTitle(path)}#${heading}]]`
      },
    },
    {
      name: 'doc_edit',
      access: 'doc',
      description:
        'Точечная правка текущего документа: заменить фрагмент find на replace (find — ровно одно вхождение, например строка, куда вставить ссылку на задачу), или after — вставить text после строки, содержащей after, или append — дописать в конец. Несколько правок сразу — одним вызовом в edits.',
      inputSchema: { type: 'object', properties: { ...TEXT_EDIT_PROPS, edits: TEXT_EDITS_PROP } },
      run: async (a) => {
        const { path, text } = await docToWrite()
        const next = applyEdits(text, editsOf(a), 'перечитай документ (doc_read)')
        await c.ui('write', { path, text: next })
        return `Изменено: ${path}`
      },
    },
    {
      name: 'doc_memory',
      access: 'doc',
      description: `Переписать память текущего документа целиком (её видят все участники и ИИ; она входит в каждый ход). Только важное надолго: цель, договорённости, решения, кто что делает, как работать в документе — очень кратко, пунктами, до ${DOC_MEMORY_MAX} знаков. Сохраняй то, что дописали люди.`,
      inputSchema: { type: 'object', properties: { text: { type: 'string' } }, required: ['text'] },
      run: async (a) => {
        const { path } = await docToWrite()
        const text = str(a.text, 'text', DOC_MEMORY_MAX * 2)
        if (text.length > DOC_MEMORY_MAX) throw new Error(`Слишком длинно (${text.length} знаков, можно до ${DOC_MEMORY_MAX}) — сократи`)
        // (written over the version this turn saw: changed meanwhile — refused with the text now, to write anew over it)
        const r = await c.ui<{ at: number; changed?: string }>('memory', { path, text, base: memoryBase })
        memoryBase = r.at
        if (r.changed) throw new Error(r.changed)
        return 'Память документа обновлена'
      },
    },
    {
      name: 'share_to_chat',
      access: 'write',
      description:
        'Дать заметку участникам чата. mode=link — ссылка на общую заметку (если заметка не общая — она станет общей, участники получат доступ на чтение по ссылке); вставь возвращённую ссылку в ответ. mode=file — отправить в чат копию файлом.',
      inputSchema: { type: 'object', properties: { path: { type: 'string' }, mode: { type: 'string', enum: ['link', 'file'] }, text: { type: 'string', description: 'Подпись к файлу' } }, required: ['path'] },
      run: async (a) => {
        const path = noteArg(c.tree, a.path)
        if (a.mode === 'file') return `Отправлен файл ${await c.ui<string>('forward', { room: c.req.room, path, agent: c.req.agent, text: typeof a.text === 'string' ? a.text : '' })}`
        return `Ссылка для ответа: ${await c.ui<string>('shareLink', { path })}`
      },
    },
    {
      name: 'folder_create',
      access: 'write',
      description: 'Папка для своей работы (документы исследования, сводки). folder — где («» — папка ИИ из настроек), name — имя. Возвращает путь.',
      inputSchema: { type: 'object', properties: { folder: { type: 'string' }, name: { type: 'string' } }, required: ['name'] },
      run: async (a) => {
        const dir = typeof a.folder === 'string' && a.folder.trim() ? a.folder.trim() : c.profile.workRoot
        const path = c.mkdir(dir, str(a.name, 'name', 120).replace(/[\\/:*?"<>|]+/g, ' ').trim())
        await c.ui('refresh', {})
        return `Создана папка: ${path}`
      },
    },
    {
      name: 'tools_find',
      access: 'read',
      description: 'Найти инструменты приложения под задачу: query — слова задачи (или area — все инструменты области); без параметров — области. Даёт имя и строку описания; подключить нужные — tools_load.',
      inputSchema: { type: 'object', properties: { query: { type: 'string' }, area: { type: 'string', enum: [...TOOL_AREAS] } } },
      run: async (a) => findTools(c.catalog?.() ?? [], { query: typeof a.query === 'string' ? a.query : undefined, area: typeof a.area === 'string' ? a.area : undefined }, c.loaded ?? new Set()),
    },
    {
      name: 'tools_load',
      access: 'read',
      description: 'Подключить инструменты по именам (из tools_find; или area — все инструменты области): их полное описание, параметры и правила; вызывать — со следующего шага. Подключай только нужные.',
      inputSchema: { type: 'object', properties: { names: { type: 'array', items: { type: 'string' } }, area: { type: 'string', enum: [...TOOL_AREAS] } } },
      run: async (a) => {
        const names = Array.isArray(a.names) ? a.names.map(String) : typeof a.names === 'string' ? [a.names] : []
        const got = toolsToLoad(c.catalog?.() ?? [], { names, area: typeof a.area === 'string' ? a.area : undefined })
        for (const t of got.tools) c.loaded?.add(t.name)
        return loadedText(got.tools, got.unknown)
      },
    },
  ]
  // (a chat with no document has no document tools)
  // (a panel chat may get its document during the turn: its document's tools are there all the same)
  const docTools = !!c.req.doc || c.req.surface === 'app'
  return filterForScope([...inArea('core', [...own.filter((t) => docTools || !t.name.startsWith('doc_')), ...chatTools(c.req, c.ui, c.turnDoc)]), ...c.base], turnScope(c.req.caller, c.req.surface)).filter((t) => mayUse(c.req.caller, t.access))
}
