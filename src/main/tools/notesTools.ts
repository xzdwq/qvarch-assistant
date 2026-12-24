import { findBlocks } from '../../notebook/domain/findBlocks'
import { fencedBlocksOf } from '../../notebook/domain/noteBlocks'
import { findLoops } from '../../notebook/domain/loop'
import { blockSpec } from '../../notebook/blocks/specs'
import { componentCatalog, componentsGuide } from '../../notebook/blocks/catalog'
import { filesOf, type VaultNode } from '../../shared/vault'
import { applyEdits, editsOf, TEXT_EDIT_PROPS, TEXT_EDITS_PROP } from '../../shared/agent/textEdits'
import { noteToWrite } from '../../shared/agent/notePaths'
import type { McpTool } from '../mcp'
import type { ToolModule } from './toolModule'
import type { ToolCtx } from '../mcpTools'
import { modelMask } from '../agent/modelMask'
import { NOTE_PATH, noteArg, OFFSET, offsetArg, opt, str } from './toolArgs'
import { toolDoc } from '../../shared/agent/spec/toolDoc'
import { TOUCH } from '../../shared/agent/touches'


function flat(nodes: VaultNode[], under = ''): Array<{ path: string; dir: boolean; board: boolean }> {
  const out: Array<{ path: string; dir: boolean; board: boolean }> = []
  const walk = (ns: VaultNode[]) => {
    for (const n of ns) {
      if (!under || n.path === under || n.path.startsWith(`${under}/`)) out.push({ path: n.path, dir: n.dir, board: !!n.board })
      if (n.children) walk(n.children)
    }
  }
  walk(nodes)
  return out
}
/** Every block of a note for the assistant: its kind, its name (a fenced block's name=, a loop's name=), its line, flags. */
function blocksOf(text: string): Array<{ kind: string; title: string; name?: string; line: number; lib?: boolean; soft?: boolean; runnable?: boolean }> {
  const fenced = new Map(fencedBlocksOf(text).map((b) => [b.line0, b]))
  const loops = new Map(findLoops(text.split('\n')).map((l) => [l.line0, l]))
  return findBlocks(text.split('\n')).map((b) => {
    const spec = blockSpec(b.kind)
    const info = fenced.get(b.line0)?.info
    const loop = loops.get(b.line0)
    return {
      kind: b.kind,
      title: spec.title,
      name: info?.name ?? loop?.info.name,
      line: b.line0,
      lib: info?.lib || undefined,
      soft: info?.soft || loop?.info.soft || undefined,
      runnable: (!!spec.runnable && !info?.lib) || (b.kind === 'loop' && loop?.end !== undefined) || undefined,
    }
  })
}

/** A note or a folder named by its full path (a note — by its name too). */
function itemArg(tree: () => VaultNode[], v: unknown): string {
  const path = str(v, 'path', 1000).replace(/^\/+|\/+$/g, '')
  return flat(tree()).some((n) => n.path === path) ? path : noteArg(tree, path)
}

/** The notes: read, written, moved; their components. */
export const toolModule: ToolModule = {
  area: 'notebook', about: 'заметки и папки: чтение, запись, компоненты',
  tools: notesTools,
  rules: [
    {
      id: 'nb.components',
      text: 'Документ — Markdown с компонентами из <components>: где компонент подходит, вставляй его, а не самодельную замену (таблицу Markdown, список, код в тексте); перед вставкой или правкой компонента — note_components kind=… (настройки и образец), исполняемых блоков — qvarch_guide.',
    },
  ],
}

/** The notes' tools: the list, a task's folder, reading, creating, writing, editing, moving, deleting, a note's data. */
export function notesTools(c: ToolCtx): McpTool[] {
  return [
    {
      name: 'note_components',
      touches: () => [{ kind: 'guide', op: 'read', ref: '', label: 'компоненты' }],
      access: 'read',
      description: toolDoc({ does: 'Как писать компонент заметки', when: 'перед вставкой или правкой компонента', returns: 'для чего он, его настройки и образец Markdown', rules: ['nb.components'] }),
      inputSchema: { type: 'object', properties: { kind: { type: 'string', enum: componentCatalog().map((x) => x.kind), description: 'Один компонент; пусто — все' } } },
      run: async (a) => componentsGuide(opt(a.kind)),
    },
    {
      name: 'notes_list',
      touches: (a) => [{ kind: 'folder', op: 'read', ref: TOUCH.s(a.folder), label: TOUCH.s(a.folder) || 'все заметки' }],
      access: 'read',
      description: toolDoc({ does: 'Папки и заметки блокнота', returns: 'пути (📁 папка, 📄 заметка, 🧩 доска)' }),
      inputSchema: { type: 'object', properties: { folder: { type: 'string', description: 'Только эта папка (путь)' } } },
      run: async (a) => {
        const list = flat(c.tree(), opt(a.folder) ?? '')
        return list.length ? list.map((x) => `${x.dir ? '📁' : x.board ? '🧩' : '📄'} ${x.path}`).join('\n') : 'Пусто'
      },
    },
    {
      name: 'task_folder',
      touches: (a) => [...TOUCH.jiraKey(TOUCH.s(a.key)), { kind: 'folder', op: 'write', ref: TOUCH.s(a.key) || TOUCH.s(a.title), label: TOUCH.s(a.title) || TOUCH.s(a.key) }],
      access: 'write',
      description: toolDoc({ does: 'Найти папку задачи (имя начинается с её ключа) или создать «КЛЮЧ — название из Jira»', when: 'тесты и документы по задаче: все — в её папке', returns: 'путь и что в папке' }),
      inputSchema: { type: 'object', properties: { key: { type: 'string', description: 'Ключ задачи Jira' }, title: { type: 'string', description: 'Название, если задачи нет в Jira' } }, required: ['key'] },
      run: async (a) => {
        const key = str(a.key, 'key', 50).trim().toUpperCase()
        const dirs = flat(c.tree()).filter((x) => x.dir)
        const found = dirs.find((d) => (d.path.split('/').pop() ?? '').toUpperCase().startsWith(key))
        if (found) {
          const inside = flat(c.tree(), found.path).filter((x) => x.path !== found.path)
          return `Папка есть: ${found.path}\n${inside.map((x) => `  ${x.dir ? '📁' : '📄'} ${x.path}`).join('\n') || '  (пустая)'}`
        }
        const issue = c.issue(key)
        const title = opt(a.title) ?? issue?.summary ?? ''
        const name = `${key}${title ? ` — ${title}` : ''}`.replace(/[\\/:*?"<>|]+/g, ' ').slice(0, 120).trim()
        const path = c.mkdir('', name)
        await c.ui('refresh', {})
        return `Создана папка: ${path}${issue ? `\nЗадача: ${issue.summary} (${issue.status})` : '\n(в Jira-кэше задачи нет)'}`
      },
    },
    {
      name: 'note_read',
      touches: (a) => TOUCH.note('read', TOUCH.s(a.path)),
      access: 'read',
      description: toolDoc({ does: 'Прочитать заметку', not: 'текущий документ — doc_read', returns: 'текст (Markdown с компонентами) и её блоки: вид, имя, строка, выполняется ли; длинная — частями (offset)' }),
      inputSchema: { type: 'object', properties: { path: NOTE_PATH, offset: OFFSET }, required: ['path'] },
      run: async (a) => {
        const path = noteArg(c.tree, a.path)
        const text = await c.ui<string>('read', { path })
        const bl = blocksOf(text)
        const said = `${text}\n\n---\nБлоки: ${bl.length ? bl.map((b) => `${b.kind} (${b.title})${b.name ? ` «${b.name}»` : ''} (строка ${b.line}${b.runnable ? ', выполняется' : ''}${b.lib ? ', lib' : ''}${b.soft ? ', soft' : ''})`).join('; ') : 'нет'}`
        return modelMask.part(said, offsetArg(a.offset))
      },
    },
    {
      name: 'note_create',
      touches: (a) => TOUCH.note('write', [TOUCH.s(a.folder), TOUCH.s(a.name)].filter(Boolean).join('/')),
      access: 'write',
      description: toolDoc({ does: 'Создать заметку в папке (свободное имя); созданная из чата сама привязывается к нему — ссылку на чат и его папки в свойства не пиши', returns: 'путь', rules: ['nb.components'] }),
      inputSchema: { type: 'object', properties: { folder: { type: 'string', description: 'Папка ("" — корень)' }, name: { type: 'string' }, text: { type: 'string', description: 'Markdown с компонентами' } }, required: ['name', 'text'] },
      run: async (a) => {
        const path = await c.ui<string>('create', { dir: opt(a.folder) ?? '', name: str(a.name, 'name', 150), text: str(a.text, 'text') })
        return `Создана: ${path}`
      },
    },
    {
      name: 'note_write',
      touches: (a) => TOUCH.note('write', TOUCH.s(a.path)),
      access: 'write',
      description: toolDoc({ does: 'Записать заметку целиком: существующую — заменить весь текст, новую по этому пути — создать', not: 'текущий документ (заменит его вместе с чатом) — doc_section / doc_edit; точечная правка — note_edit', returns: 'создана или заменена', rules: ['nb.components'] }),
      inputSchema: { type: 'object', properties: { path: { ...NOTE_PATH, description: 'Полный путь от корня блокнота: папка/Имя (как в строке «Документ (…)»)' }, text: { type: 'string' } }, required: ['path', 'text'] },
      run: async (a) => {
        const to = noteToWrite(str(a.path, 'path', 1000), filesOf(c.tree()))
        if ('error' in to) throw new Error(to.error)
        await c.ui('write', { path: to.path, text: str(a.text, 'text') })
        return to.created ? `Создана новая заметка: ${to.path}` : `Записано (текст заменён целиком): ${to.path}`
      },
    },
    {
      name: 'note_edit',
      touches: (a) => TOUCH.note('write', TOUCH.s(a.path)),
      access: 'write',
      description: toolDoc({ does: 'Точечная правка заметки: find → replace (ровно одно вхождение), text после строки с after, append — в конец; несколько правок — одним вызовом в edits', not: 'текущий документ — doc_edit', returns: 'изменено или почему нет' }),
      inputSchema: { type: 'object', properties: { path: NOTE_PATH, ...TEXT_EDIT_PROPS, edits: TEXT_EDITS_PROP }, required: ['path'] },
      run: async (a) => {
        const path = noteArg(c.tree, a.path)
        const text = applyEdits(await c.ui<string>('read', { path }), editsOf(a), 'прочитай заметку заново (note_read)')
        await c.ui('write', { path, text })
        return `Изменено: ${path}`
      },
    },
    {
      name: 'note_move',
      touches: (a) => TOUCH.moved(TOUCH.s(a.path), a.folder === undefined ? undefined : TOUCH.s(a.folder), TOUCH.s(a.name)),
      access: 'write',
      description: toolDoc({ does: 'Переместить и / или переименовать заметку или папку (как в дереве: вкладки, запуски и ссылки на неё следуют за ней)', returns: 'новый путь' }),
      inputSchema: { type: 'object', properties: { path: NOTE_PATH, folder: { type: 'string', description: 'Куда ("" — корень; не задана — та же папка)' }, name: { type: 'string', description: 'Новое имя (не задано — прежнее)' } }, required: ['path'] },
      run: async (a) => {
        const path = itemArg(c.tree, a.path)
        const folder = a.folder === undefined ? path.split('/').slice(0, -1).join('/') : String(a.folder).replace(/^\/+|\/+$/g, '')
        const name = opt(a.name)
        if (a.folder === undefined && !name) throw new Error('Нужно folder или name')
        if (folder === path || folder.startsWith(`${path}/`)) throw new Error('Папку нельзя переместить в неё саму')
        const to = await c.ui<string>('move', { path, dir: folder, name })
        return `Перемещено: ${path} → ${to}`
      },
    },
    {
      name: 'note_delete',
      touches: (a) => TOUCH.note('write', TOUCH.s(a.path)).map((t) => ({ ...t, gone: true })),
      access: 'write',
      risk: 'risky',
      description: toolDoc({ does: 'Удалить заметку или папку (со всем внутри) в корзину — после подтверждения пользователя' }),
      inputSchema: { type: 'object', properties: { path: NOTE_PATH }, required: ['path'] },
      run: async (a) => {
        const path = itemArg(c.tree, a.path)
        await c.ui('remove', { path })
        return `В корзине: ${path}`
      },
    },
    {
      name: 'data_set',
      touches: (a) => TOUCH.note('write', TOUCH.s(a.path)),
      access: 'write',
      description: toolDoc({ does: 'Записать в заметку блок данных ```json name=…: есть — заменить значение, нет — добавить (после «## Данные», иначе в конец); значение — переменная для других блоков', when: 'мок-данные, настройки теста' }),
      inputSchema: { type: 'object', properties: { path: NOTE_PATH, name: { type: 'string', description: 'Имя переменной (латиница)' }, value: { description: 'Любое JSON-значение' } }, required: ['path', 'name', 'value'] },
      run: async (a) => {
        const path = noteArg(c.tree, a.path)
        const name = str(a.name, 'name', 60)
        if (!/^[A-Za-z_$][\w$]*$/.test(name)) throw new Error('name — латиница, цифры, _ (не с цифры)')
        const body = JSON.stringify(a.value, null, 2)
        const text = await c.ui<string>('read', { path })
        const lines = text.split('\n')
        const b = fencedBlocksOf(text).find((x) => x.kind === 'data' && x.info.name === name)
        let next: string
        if (b) {
          lines.splice(b.line0, b.line1 - b.line0 - 1, ...body.split('\n'))
          next = lines.join('\n')
        } else {
          const block = `\`\`\`json name=${name}\n${body}\n\`\`\``
          const h = lines.findIndex((l) => /^#{2,3}\s+(данные|мок|mock|data)/i.test(l))
          if (h >= 0) {
            lines.splice(h + 1, 0, '', block)
            next = lines.join('\n')
          } else next = `${text.replace(/\n*$/, '')}\n\n${block}\n`
        }
        await c.ui('write', { path, text: next })
        return `${b ? 'Обновлён' : 'Добавлен'} блок данных «${name}» в ${path}`
      },
    },
  ]
}
