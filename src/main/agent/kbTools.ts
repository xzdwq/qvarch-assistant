import { inFolders, type AgentProfile } from '../../shared/agent/profiles'
import { clipText } from '../../shared/agent/clip'
import { reasonText, type GraphReason, type RelatedNote } from '../../shared/notebook/graph'
import { kbRef, maskPrivateBlocks, parseKbRef } from '../../shared/notebook/kbChunks'
import type { VaultNode } from '../../shared/vault'
import type { McpTool } from '../mcp'
import type { KbHit } from '../vault/graphStore'
import { OFFSET, noteArg, offsetArg } from '../tools/toolArgs'
import { toolDoc } from '../../shared/agent/spec/toolDoc'
import { TOUCH } from '../../shared/agent/touches'

/** What the knowledge base's tools reach: the notes the agent may see, the index, the graph, a note's text. */
export interface KbCtx {
  profile: AgentProfile
  tree: () => VaultNode[]
  kb: (q: string, limit: number) => KbHit[]
  graph: (q: string) => Map<string, GraphReason[]>
  related: (path: string) => RelatedNote[]
  /** A note's text as it is now (the window's, unsaved edits too). */
  read: (path: string) => Promise<string>
  /** The note the chat is in, if any. */
  docPath?: string
}

const SNIPPET = 200
/** A frontmatter's lines at a note's top (its properties and tags). */
const FRONTMATTER = /^---\n[\s\S]*?\n---(?:\n|$)/

const snippet = (text: string) => {
  const one = text.replace(/\s+/g, ' ').trim()
  return one.length > SNIPPET ? `${one.slice(0, SNIPPET)}…` : one
}

/**
 * The knowledge base on demand: a search gives references (a note's lines, a block), a reference is read by its lines,
 * a note's related ones come by the graph — nothing is loaded whole up front.
 */
export function kbTools(c: KbCtx): McpTool[] {
  const mine = (path: string) => inFolders(c.profile, path)
  return [
    {
      name: 'kb_search',
      touches: (a) => [{ kind: 'search', op: 'search', ref: TOUCH.s(a.query), label: `«${TOUCH.cut(TOUCH.s(a.query), 40)}»` }],
      access: 'read',
      description: toolDoc({
        does: 'Поиск по базе знаний — все заметки, словоформы',
        returns: 'ссылки на куски `путь#Lот-Lдо · заметка › раздел [блок] · начало текста`, лучшие первыми, и заметки, найденные графом (`#тег`, таблица SQL, запрос `/api/…`, сайт, задача); дальше — kb_read по ссылке',
      }),
      inputSchema: { type: 'object', properties: { query: { type: 'string' }, limit: { type: 'number', description: 'Сколько кусков (по умолчанию 12, не больше 40)' } }, required: ['query'] },
      run: async (a) => {
        const q = String(a.query ?? '').trim()
        if (!q) throw new Error('Нужен параметр query')
        const limit = Math.min(40, Math.max(1, Number(a.limit) || 12))
        const hits = c.kb(q, limit * 2).filter((h) => mine(h.path)).slice(0, limit)
        const lines = hits.map((h) => `${kbRef(h.path, h.lineFrom, h.lineTo)} · ${h.title}${h.heading ? ` › ${h.heading}` : ''}${h.block ? ` [${h.block.kind}${h.block.name ? ` ${h.block.name}` : ''}]` : ''} · ${snippet(h.text)}`)
        const seen = new Set(hits.map((h) => h.path))
        const byGraph = [...c.graph(q)].filter(([p]) => mine(p) && !seen.has(p)).slice(0, 20)
        const graph = byGraph.map(([p, via]) => `${p} (по связям: ${via.map(reasonText).join(', ')})`)
        if (!lines.length && !graph.length) return 'Ничего не найдено — попробуй другие слова'
        return [...lines, ...(graph.length ? ['', 'По графу:', ...graph] : [])].join('\n')
      },
    },
    {
      name: 'kb_read',
      touches: (a) => TOUCH.note('read', TOUCH.s(a.ref).replace(/#L\d+(?:-L?\d+)?$/, '')),
      access: 'read',
      description: toolDoc({ does: 'Прочитать найденное kb_search', returns: 'строки по ссылке с номерами и свойства заметки; путь без строк — заметка целиком' }),
      inputSchema: { type: 'object', properties: { ref: { type: 'string', description: 'Ссылка из kb_search (`путь#L10-L24`) или путь' }, offset: OFFSET }, required: ['ref'] },
      run: async (a) => {
        const r = parseKbRef(String(a.ref ?? ''))
        const path = noteArg(c.tree, r.path)
        if (!mine(path)) throw new Error(`Заметка ${path} вне папок этого ИИ`)
        const text = maskPrivateBlocks(await c.read(path))
        const lines = text.split('\n')
        const numbered = (from: number, to: number) =>
          lines
            .slice(from - 1, to)
            .map((l, i) => `${from + i}: ${l}`)
            .join('\n')
        if (r.lineFrom === undefined) return clipText(`${path} (${lines.length} строк)\n${numbered(1, lines.length)}`, offsetArg(a.offset))
        const to = Math.min(r.lineTo ?? r.lineFrom, lines.length)
        if (r.lineFrom > lines.length) return `В ${path} только ${lines.length} строк — заметка изменилась, найди заново (kb_search)`
        const front = FRONTMATTER.exec(text)?.[0]
        const props = front && r.lineFrom > 1 ? `Свойства:\n${front.trim()}\n\n` : ''
        return clipText(`${props}${path}, строки ${r.lineFrom}–${to} из ${lines.length}:\n${numbered(r.lineFrom, to)}`, offsetArg(a.offset))
      },
    },
    {
      name: 'kb_related',
      touches: (a, doc) => TOUCH.note('read', TOUCH.s(a.ref).replace(/#L\d+(?:-L?\d+)?$/, '') || doc),
      access: 'read',
      description: toolDoc({ does: 'Связанное с заметкой по графу', returns: 'кто ссылается сюда, куда ссылается она, общие теги, таблицы SQL, запросы, задачи — сильнейшие первыми, с причинами' }),
      inputSchema: { type: 'object', properties: { ref: { type: 'string', description: 'Ссылка или путь; «» — текущий документ' } } },
      run: async (a) => {
        const raw = String(a.ref ?? '').trim()
        const path = raw ? noteArg(c.tree, parseKbRef(raw).path) : c.docPath
        if (!path) return 'Чат без документа — укажи ref'
        const list = c.related(path).filter((r) => mine(r.path))
        return list.length ? list.map((r) => `${r.path}: ${r.reasons.map(reasonText).join(', ')}`).join('\n') : `У ${path} нет связанных заметок`
      },
    },
  ]
}
