import { DAILY_DIR, dailyNoteName, dailyNotePath, dailyNoteText, isDayKey } from '../../notebook/domain/dailyNote'
import { dayKey } from '../../shared/timeline'
import { filesOf, type VaultNode } from '../../shared/vault'
import { propsOf, propText, withProp, type PropValue } from '../../shared/notebook/noteProps'
import { fieldOf, parseQuery, queryColumns, runQuery, type QueryNote } from '../../shared/notebook/noteQuery'
import { EXPORT_FORMATS, isExportFormat } from '../../shared/notebook/noteExport'
import type { McpTool } from '../mcp'
import type { ToolModule } from './toolModule'
import type { ToolCtx } from '../mcpTools'
import { NOTE_PATH, noteArg, opt, str } from './toolArgs'
import { toolDoc } from '../../shared/agent/spec/toolDoc'

/**
 * The notes as a knowledge base: a note's properties (its front matter) read and set, the notes picked by them (a
 * collection), the day's note, a note saved as a PDF / an HTML page, a link's page read for its card.
 */

const PATH = NOTE_PATH

/** The notes as collections see them (the tree's facts: properties, tags). */
function queryNotes(nodes: readonly VaultNode[]): QueryNote[] {
  const out: QueryNote[] = []
  const walk = (ns: readonly VaultNode[]) => {
    for (const n of ns) {
      if (n.dir) walk(n.children ?? [])
      else if (!n.board && n.path.endsWith('.md')) {
        const props = n.props ?? {}
        const fromProps = Array.isArray(props.tags) ? props.tags : []
        out.push({ path: n.path, name: n.name, mtime: n.mtime, ctime: n.ctime, props, tags: [...new Set([...(n.tags ?? []), ...fromProps].map((t) => t.toLowerCase()))] })
      }
    }
  }
  walk(nodes)
  return out
}
/** A JSON value as a property's (null — taken away). */
function propValueOf(v: unknown): PropValue | undefined {
  if (v === null || v === undefined) return undefined
  if (Array.isArray(v)) return v.map((x) => String(x))
  if (typeof v === 'boolean' || typeof v === 'number') return v
  return String(v)
}

/** The notes as knowledge: properties, the day's notes, export. */
export const toolModule: ToolModule = { area: 'notebook', about: 'свойства и выборки заметок, ежедневная заметка, экспорт', tools: knowledgeTools }

export function knowledgeTools(c: ToolCtx): McpTool[] {
  return [
    {
      name: 'note_props',
      access: 'read',
      description: toolDoc({ does: 'Свойства заметки (front matter: status, owner, due, tags…)', returns: 'ключ, значение, тип каждого' }),
      inputSchema: { type: 'object', properties: { path: PATH }, required: ['path'] },
      run: async (a) => {
        const path = noteArg(c.tree, a.path)
        const ps = propsOf(await c.ui<string>('read', { path }))
        return ps.length ? ps.map((p) => `${p.key}: ${propText(p.value)} (${p.type})`).join('\n') : 'Свойств нет'
      },
    },
    {
      name: 'note_props_set',
      access: 'write',
      description: toolDoc({ does: 'Задать свойства заметки (front matter); остальной текст не меняется' }),
      inputSchema: { type: 'object', properties: { path: PATH, props: { type: 'object', description: 'Ключ → значение: строка, число, true/false, массив строк — список, дата — "YYYY-MM-DD", null — убрать. Например {"status": "в работе", "due": "2026-12-31", "tags": ["релиз"], "old": null}' } }, required: ['path', 'props'] },
      run: async (a) => {
        const path = noteArg(c.tree, a.path)
        if (!a.props || typeof a.props !== 'object' || Array.isArray(a.props)) throw new Error('props — объект ключ → значение')
        let text = await c.ui<string>('read', { path })
        for (const [k, v] of Object.entries(a.props as Record<string, unknown>)) text = withProp(text, k, propValueOf(v))
        await c.ui('write', { path, text, quiet: true })
        return `Свойства записаны: ${path}`
      },
    },
    {
      name: 'notes_query',
      access: 'read',
      description: toolDoc({ does: 'Подборка заметок по свойствам, тегам и папке (как компонент notes)', returns: 'пути и запрошенные поля' }),
      inputSchema: {
        type: 'object',
        properties: {
          query: {
            type: 'string',
            description:
              'Строки блока: folder: папка; tag: тег; where: ключ оп значение (оп = != < > <= >= ~; today, today+7 для дат; `where: ключ` — есть значение); sort: -ключ; columns: ключи; limit: N. Свои поля: file.name, file.folder, file.modified, file.created. Например "folder: Проекты\\nwhere: status != готово\\nsort: due"',
          },
        },
        required: ['query'],
      },
      run: async (a) => {
        const q = parseQuery(str(a.query, 'query', 4000))
        const found = runQuery(q, queryNotes(c.tree()), dayKey(Date.now()))
        if (!found.length) return 'Нет заметок под условия'
        const cols = queryColumns(q, found)
        return found.map((n) => `${n.path}${cols.length ? ' — ' : ''}${cols.map((k) => `${k}: ${propText(fieldOf(n, k) ?? '')}`).join('; ')}`).join('\n')
      },
    },
    {
      name: 'daily_note',
      access: 'write',
      description: toolDoc({ does: `Заметка дня (папка «${DAILY_DIR}», файл ДД.ММ.ГГГГ): найти, а нет — создать с работой за день из «Моей работы»`, returns: 'путь и текст' }),
      inputSchema: { type: 'object', properties: { day: { type: 'string', description: 'ГГГГ-ММ-ДД; пусто — сегодня' } } },
      run: async (a) => {
        const day = opt(a.day) ?? dayKey(Date.now())
        if (!isDayKey(day)) throw new Error('day — дата ГГГГ-ММ-ДД')
        const want = dailyNotePath(day)
        const have = filesOf(c.tree()).find((f) => f.toLowerCase() === want.toLowerCase())
        const path = have ?? (await c.ui<string>('create', { dir: DAILY_DIR, name: dailyNoteName(day), text: dailyNoteText(day), quiet: true }))
        return `${have ? 'Заметка дня' : 'Создана заметка дня'}: ${path}\n\n${await c.ui<string>('read', { path })}`
      },
    },
    {
      name: 'note_export',
      access: 'write',
      description: toolDoc({ does: 'Сохранить заметку одним файлом: свойства таблицей, вставленные заметки ![[…]] и картинки внутри', returns: 'путь файла' }),
      inputSchema: { type: 'object', properties: { path: PATH, format: { type: 'string', enum: [...EXPORT_FORMATS] }, file: { type: 'string', description: 'Полный путь файла на компьютере, например C:\\Users\\me\\Desktop\\Отчёт.pdf' } }, required: ['path', 'format', 'file'] },
      run: async (a) => {
        const path = noteArg(c.tree, a.path)
        if (!isExportFormat(a.format)) throw new Error(`format — ${EXPORT_FORMATS.join(' или ')}`)
        // (what was typed a moment ago written first)
        await c.ui('save', {})
        return `Сохранено: ${await c.exportNote(path, a.format, str(a.file, 'file', 1000))}`
      },
    },
    {
      name: 'link_preview',
      access: 'read',
      description: toolDoc({ does: 'Карточка страницы по адресу, как у ссылки в заметке (через профиль встроенного браузера — внутренние сайты тоже)', not: 'содержимое страницы — page_read', returns: 'заголовок, описание, сайт' }),
      inputSchema: { type: 'object', properties: { url: { type: 'string' } }, required: ['url'] },
      run: async (a) => {
        const url = str(a.url, 'url', 2000)
        if (!/^https?:\/\//i.test(url)) throw new Error('url — адрес http(s)')
        const p = await c.linkPreview(url)
        return [p.title, p.description, p.site, p.url].filter(Boolean).join('\n')
      },
    },
  ]
}
