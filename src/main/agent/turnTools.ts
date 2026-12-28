import { noteForAgent } from '../../shared/agent/parts/document'
import { moduleAreaTitles } from '../mcpTools'
import { DOC_MEMORY_MAX } from '../../shared/agent/docAi'
import type { AgentProfile } from '../../shared/agent/profiles'
import { mayUse, turnScope, type TurnRequest } from '../../shared/agent/turn'
import { modelMask } from './modelMask'
import { NOTE_PATH, OFFSET, offsetArg } from '../tools/toolArgs'
import { toolDoc } from '../../shared/agent/spec/toolDoc'
import { filterForScope, inArea, TOOL_AREAS } from '../../shared/agent/toolPolicy'
import { findTools, loadedText, toolsToLoad } from '../../shared/agent/toolFinder'
import { appAreaData } from '../tools/areaData'
import { linkRefOf, sectionOf, withSection } from '../../shared/notebook/links'
import { readWebText } from '../browser/webRead'
import { parseNoteLink } from '../../shared/noteEvents'
import { sharedDocOf } from '../../shared/transport/space'
import { filesOf, resolveWiki, type VaultNode } from '../../shared/vault'
import type { GraphReason, RelatedNote } from '../../shared/notebook/graph'
import type { KbHit } from '../vault/graphStore'
import { kbTools } from './kbTools'
import { chatTools } from './chatTools'
import { applyEdits, editsOf, TEXT_EDIT_PROPS, TEXT_EDITS_PROP } from '../../shared/agent/textEdits'
import type { McpTool } from '../mcp'
import { noteArg } from '../tools/toolArgs'
import { TOUCH } from '../../shared/agent/touches'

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

export function turnTools(c: TurnToolsCtx): McpTool[] {
  const docPath = () => c.turnDoc.path
  /** The memory's version this turn saw (its own rewrite — the next one's). */
  let memoryBase = c.req.memory?.memory?.at ?? 0
  const read = (path: string) => c.ui<string>('read', { path })

  /** What a link points to, read (a note, a part of it, a shared note, a task, an event, a file, a web address) — each from `offset`. */
  async function openLink(raw: string, offset: number): Promise<string> {
    const cut = (s: string) => modelMask.part(s, offset)
    const known = c.req.links.find((l) => l.raw === raw || l.raw.includes(raw))
    const l = linkRefOf(known?.raw ?? raw)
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
      case 'jira': {
        // (read as jira_issue reads it: whole, with the people by roles and the comments — any task, not only the note's)
        const ref = parseNoteLink(l.target)
        const issueTool = c.base.find((t) => t.name === 'jira_issue')
        if (ref?.kind === 'jira' && issueTool) return issueTool.run({ key: ref.key, offset })
        return cut(known?.full ?? known?.says ?? 'Нет данных')
      }
      case 'event':
        return cut(known?.full ?? known?.says ?? 'Нет данных о событии — события дня: work_today (day)')
      case 'file':
        return `Файл ${l.target} (содержимое файлов-картинок и записей не читается)`
      case 'chat':
        // (another chat of the owner's: read for the owner's own turns only — never for someone else's call)
        return c.req.caller === 'owner' ? cut(await c.ui<string>('chatRead', { url: l.target })) : 'Чужие чаты владельца по чужой просьбе не читаются'
      case 'web':
        // (read through the owner's browser profile — their sign-ins: for the owner's own turns only)
        return c.req.caller === 'owner' ? cut(await readWebText(l.target)) : `Внешняя ссылка ${l.target}: адреса читаются только по просьбе владельца`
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
      touches: (_a, doc) => [{ kind: 'doc', op: 'read', ref: doc, label: TOUCH.noteName(doc) }],
      atHand: true,
      access: 'read',
      description: toolDoc({ does: 'Текущий документ — в котором идёт обсуждение', when: 'в контексте он обрезан или мог измениться', returns: 'свежий текст' }),
      inputSchema: { type: 'object', properties: { offset: OFFSET } },
      run: async (a) => {
        const path = docPath()
        return path ? modelMask.part(noteForAgent(await read(path)), offsetArg(a.offset)) : 'Чат без документа'
      },
    },
    {
      name: 'link_read',
      touches: (a) => {
        const raw = TOUCH.s(a.link)
        const l = TOUCH.linkRefOf(raw)
        return raw ? [TOUCH.linked[l.kind](l)] : []
      },
      atHand: true,
      access: 'read',
      description: toolDoc({
        does: 'Открыть ссылку: [[Заметка]], [[Заметка#Раздел]], общую заметку, задачу Jira, событие, файл, чат; http(s)-адрес — прочитать без вкладки (через профиль браузера, скрипты страницы не выполняются)',
        not: 'со страницей нужно действовать или её собирают скрипты — browser_go и page_read',
        returns: 'что за ссылкой; задача Jira — как jira_issue: описание, люди по ролям, комментарии; адрес — текст страницы со ссылками ([текст](адрес)) или файл как есть, длинное — частями (offset)',
        rules: ['tools.links'],
      }),
      inputSchema: { type: 'object', properties: { link: { type: 'string', description: 'Ссылка как написана (и голый адрес qvarch://… или https://…) или имя заметки' }, offset: OFFSET }, required: ['link'] },
      run: (a) => openLink(str(a.link, 'link', 2000), offsetArg(a.offset)),
    },
    // the knowledge base: found by references, read by lines, related by the graph
    ...kbTools({ profile: c.profile, tree: c.tree, kb: c.kb, graph: c.graph, related: c.related, read, docPath: c.req.doc?.path }),
    {
      name: 'chat_history',
      touches: () => [{ kind: 'chat', op: 'read', ref: '', label: 'история чата' }],
      access: 'read',
      description: toolDoc({ does: 'Сообщения обсуждения, не вошедшие в контекст: до вопроса и после него', returns: 'сообщения «Имя: текст»' }),
      inputSchema: { type: 'object', properties: { count: { type: 'number', description: 'Сколько (по умолчанию 50)' }, skip: { type: 'number', description: 'Сколько последних пропустить' }, offset: OFFSET } },
      run: async (a) => {
        const others = c.req.messages.filter((_m, i) => i !== c.req.question)
        const skip = Math.max(0, Number(a.skip) || 0)
        const count = Math.min(200, Math.max(1, Number(a.count) || 50))
        const part = others.slice(Math.max(0, others.length - skip - count), Math.max(0, others.length - skip))
        return part.length ? modelMask.part(part.map((m) => `${m.name}: ${m.text}${m.attach ? `\n  ${m.attach}` : ''}`).join('\n'), offsetArg(a.offset)) : 'Других сообщений нет'
      },
    },
    {
      name: 'doc_section',
      touches: (a, doc) => [{ kind: 'section', op: 'write', ref: `${doc}#${TOUCH.s(a.heading).replace(/^#+\s*/, '')}`, label: TOUCH.s(a.heading).replace(/^#+\s*/, '') }],
      atHand: true,
      access: 'doc',
      description: toolDoc({ does: 'Записать в текущий документ раздел «## heading»: есть — заменить его текст, нет — добавить в конец', returns: 'ссылка на раздел [[Документ#Раздел]]' }),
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
      touches: (_a, doc) => [{ kind: 'doc', op: 'write', ref: doc, label: TOUCH.noteName(doc) }],
      atHand: true,
      access: 'doc',
      description: toolDoc({ does: 'Точечная правка текущего документа — как note_edit', returns: 'изменено или почему нет' }),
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
      touches: () => [{ kind: 'memory', op: 'write', ref: '', label: 'память документа' }],
      atHand: true,
      access: 'doc',
      description: toolDoc({ does: `Переписать память текущего документа целиком — пунктами, до ${DOC_MEMORY_MAX} знаков, сохраняя дописанное людьми; не пересказ обсуждения`, returns: 'обновлена или чем её успели изменить' }),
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
      touches: (a) => TOUCH.note('write', TOUCH.s(a.path)),
      access: 'write',
      description: toolDoc({ does: 'Дать заметку участникам чата: ссылкой на общую (не общая — станет общей, участники читают по ссылке) или копией файлом', returns: 'link — ссылка: вставь её в ответ; file — отправлено' }),
      inputSchema: { type: 'object', properties: { path: NOTE_PATH, mode: { type: 'string', enum: ['link', 'file'] }, text: { type: 'string', description: 'Подпись к файлу' } }, required: ['path'] },
      run: async (a) => {
        const path = noteArg(c.tree, a.path)
        if (a.mode === 'file') return `Отправлен файл ${await c.ui<string>('forward', { room: c.req.room, path, agent: c.req.agent, text: typeof a.text === 'string' ? a.text : '' })}`
        return `Ссылка для ответа: ${await c.ui<string>('shareLink', { path })}`
      },
    },
    {
      name: 'folder_create',
      touches: (a) => [{ kind: 'folder', op: 'write', ref: [TOUCH.s(a.folder), TOUCH.s(a.name)].filter(Boolean).join('/'), label: TOUCH.s(a.name) }],
      access: 'write',
      description: toolDoc({ does: 'Создать папку для своей работы (документы исследования, сводки)', returns: 'путь' }),
      inputSchema: { type: 'object', properties: { folder: { type: 'string', description: 'Где («» — папка ИИ из настроек)' }, name: { type: 'string' } }, required: ['name'] },
      run: async (a) => {
        const dir = typeof a.folder === 'string' && a.folder.trim() ? a.folder.trim() : c.profile.workRoot
        const path = c.mkdir(dir, str(a.name, 'name', 120).replace(/[\\/:*?"<>|]+/g, ' ').trim())
        await c.ui('refresh', {})
        return `Создана папка: ${path}`
      },
    },
    {
      name: 'tools_find',
      atHand: true,
      access: 'read',
      description: toolDoc({ does: 'Найти инструменты приложения под задачу', returns: 'имя и строка описания каждого; без параметров — области' }),
      inputSchema: { type: 'object', properties: { query: { type: 'string', description: 'Слова задачи' }, area: { type: 'string', enum: [...TOOL_AREAS], description: 'Все инструменты области' } } },
      run: async (a) => findTools(c.catalog?.() ?? [], { query: typeof a.query === 'string' ? a.query : undefined, area: typeof a.area === 'string' ? a.area : undefined }, c.loaded ?? new Set(), moduleAreaTitles()),
    },
    {
      name: 'tools_load',
      atHand: true,
      access: 'read',
      description: toolDoc({ does: 'Подключить нужные инструменты: вызывать их — со следующего шага', returns: 'их полное описание, параметры, правила их областей и данные, о которых правила говорят' }),
      inputSchema: { type: 'object', properties: { names: { type: 'array', items: { type: 'string' }, description: 'Имена из tools_find' }, area: { type: 'string', enum: [...TOOL_AREAS], description: 'Все инструменты области' } } },
      run: async (a) => {
        const names = Array.isArray(a.names) ? a.names.map(String) : typeof a.names === 'string' ? [a.names] : []
        const all = c.catalog?.() ?? []
        const got = toolsToLoad(all, { names, area: typeof a.area === 'string' ? a.area : undefined })
        for (const t of got.tools) c.loaded?.add(t.name)
        return loadedText(got.tools, got.unknown, appAreaData(all))
      },
    },
  ]
  // (a chat with no document has no document tools)
  // (a panel chat may get its document during the turn: its document's tools are there all the same)
  const docTools = !!c.req.doc || c.req.surface === 'app'
  return filterForScope([...inArea('core', [...own.filter((t) => docTools || !t.name.startsWith('doc_')), ...chatTools(c.req, c.ui, c.turnDoc)]), ...c.base], turnScope(c.req.caller, c.req.surface)).filter((t) => mayUse(c.req.caller, t.access))
}
