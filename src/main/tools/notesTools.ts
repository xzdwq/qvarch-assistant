import { findBlocks } from '../../notebook/domain/findBlocks'
import { fencedBlocksOf } from '../../notebook/domain/noteBlocks'
import { findLoops } from '../../notebook/domain/loop'
import { BLOCK_SPECS } from '../../notebook/blocks/specs'
import { componentsGuide } from '../../notebook/blocks/catalog'
import { filesOf, type VaultNode } from '../../shared/vault'
import { applyEdits, editsOf, TEXT_EDIT_PROPS, TEXT_EDITS_PROP } from '../../shared/agent/textEdits'
import { noteToWrite } from '../../shared/agent/notePaths'
import type { McpTool } from '../mcp'
import type { ToolCtx } from '../mcpTools'
import { noteArg, opt, str } from './toolArgs'

/** What every note's path is (said in the tools' schema). */
const PATH = { type: 'string', description: 'Полный путь от корня блокнота: папка/Имя (как в строке «Документ (…)»); имя без папки — единственная заметка с таким именем' }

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
    const spec = BLOCK_SPECS[b.kind]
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

/** The notes' tools: the list, a task's folder, reading, creating, writing, editing, moving, deleting, a note's data. */
export function notesTools(c: ToolCtx): McpTool[] {
  return [
    {
      name: 'note_components',
      access: 'read',
      description: 'Компоненты заметок Qvarch (работа за период, график, таблица, выноска, схема, запросы, SQL…): для чего каждый, его настройки и образец Markdown. kind — один компонент (work, chart…), пусто — все.',
      inputSchema: { type: 'object', properties: { kind: { type: 'string' } } },
      run: async (a) => componentsGuide(opt(a.kind)),
    },
    {
      name: 'notes_list',
      access: 'read',
      description: 'Список папок и заметок блокнота (пути). folder — показать только эту папку.',
      inputSchema: { type: 'object', properties: { folder: { type: 'string', description: 'Путь папки, например «ABC-123 Статусы»' } } },
      run: async (a) => {
        const list = flat(c.tree(), opt(a.folder) ?? '')
        return list.length ? list.map((x) => `${x.dir ? '📁' : x.board ? '🧩' : '📄'} ${x.path}`).join('\n') : 'Пусто'
      },
    },
    {
      name: 'task_folder',
      access: 'write',
      description: 'Папка задачи: находит папку, чьё имя начинается с ключа задачи (ABC-123), иначе создаёт «КЛЮЧ — название из Jira». Все тесты и документы по задаче — в ней.',
      inputSchema: { type: 'object', properties: { key: { type: 'string', description: 'Ключ задачи Jira, например ABC-42' }, title: { type: 'string', description: 'Название, если задачи нет в Jira' } }, required: ['key'] },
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
      access: 'read',
      description: 'Текст заметки (Markdown с блоками) и список её блоков (вид, имя, строка).',
      inputSchema: { type: 'object', properties: { path: PATH }, required: ['path'] },
      run: async (a) => {
        const path = noteArg(c.tree, a.path)
        const text = await c.ui<string>('read', { path })
        const bl = blocksOf(text)
        return `${text}\n\n---\nБлоки: ${bl.length ? bl.map((b) => `${b.kind} (${b.title})${b.name ? ` «${b.name}»` : ''} (строка ${b.line}${b.runnable ? ', выполняется' : ''}${b.lib ? ', lib' : ''}${b.soft ? ', soft' : ''})`).join('; ') : 'нет'}`
      },
    },
    {
      name: 'note_create',
      access: 'write',
      description: 'Новая заметка в папке (свободное имя). Текст — Markdown с блоками (см. qvarch_guide). Созданная из чата заметка сама привязывается к нему: ссылка на чат (chats) и папки компьютера чата (dirs) в её свойствах — писать их не нужно. Возвращает путь.',
      inputSchema: { type: 'object', properties: { folder: { type: 'string', description: 'Папка ("" — корень)' }, name: { type: 'string' }, text: { type: 'string' } }, required: ['name', 'text'] },
      run: async (a) => {
        const path = await c.ui<string>('create', { dir: opt(a.folder) ?? '', name: str(a.name, 'name', 150), text: str(a.text, 'text') })
        return `Создана: ${path}`
      },
    },
    {
      name: 'note_write',
      access: 'write',
      description:
        'Записать заметку целиком по полному пути (существующую — заменить весь текст; новой по этому пути — создать). В текущий документ пиши doc_section / doc_edit: note_write заменит его целиком, вместе с чатом.',
      inputSchema: { type: 'object', properties: { path: { ...PATH, description: 'Полный путь от корня блокнота: папка/Имя (как в строке «Документ (…)»)' }, text: { type: 'string' } }, required: ['path', 'text'] },
      run: async (a) => {
        const to = noteToWrite(str(a.path, 'path', 1000), filesOf(c.tree()))
        if ('error' in to) throw new Error(to.error)
        await c.ui('write', { path: to.path, text: str(a.text, 'text') })
        return to.created ? `Создана новая заметка: ${to.path}` : `Записано (текст заменён целиком): ${to.path}`
      },
    },
    {
      name: 'note_edit',
      access: 'write',
      description: 'Точечная правка: заменить фрагмент find на replace (find должен встречаться ровно один раз), или after — вставить text после строки, содержащей after, или append — дописать в конец. Несколько правок сразу — одним вызовом в edits.',
      inputSchema: { type: 'object', properties: { path: PATH, ...TEXT_EDIT_PROPS, edits: TEXT_EDITS_PROP }, required: ['path'] },
      run: async (a) => {
        const path = noteArg(c.tree, a.path)
        const text = applyEdits(await c.ui<string>('read', { path }), editsOf(a), 'прочитай заметку заново (note_read)')
        await c.ui('write', { path, text })
        return `Изменено: ${path}`
      },
    },
    {
      name: 'note_move',
      access: 'write',
      description: 'Переместить и / или переименовать заметку или папку (как в дереве: открытые вкладки, запуски и ссылки на неё следуют за ней). folder — куда ("" — корень; не задана — та же папка), name — новое имя (не задано — прежнее). Возвращает новый путь.',
      inputSchema: { type: 'object', properties: { path: PATH, folder: { type: 'string' }, name: { type: 'string' } }, required: ['path'] },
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
      access: 'write',
      risk: 'risky',
      description: 'Удалить заметку или папку (со всем внутри) в корзину — после подтверждения пользователя.',
      inputSchema: { type: 'object', properties: { path: PATH }, required: ['path'] },
      run: async (a) => {
        const path = itemArg(c.tree, a.path)
        await c.ui('remove', { path })
        return `В корзине: ${path}`
      },
    },
    {
      name: 'data_set',
      access: 'write',
      description: 'Мок-данные / настройки в заметку: блок данных с именем name (```json name=…) — заменяет значение, если такой есть, иначе добавляет блок (после заголовка «## Данные», если он есть, иначе в конец). Значение доступно другим блокам как переменная.',
      inputSchema: { type: 'object', properties: { path: PATH, name: { type: 'string', description: 'Имя переменной (латиница)' }, value: { description: 'Любое JSON-значение' } }, required: ['path', 'name', 'value'] },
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
