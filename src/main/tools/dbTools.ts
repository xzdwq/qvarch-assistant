import { randomUUID } from 'node:crypto'
import type { McpTool } from '../mcp'
import type { ToolModule } from './toolModule'
import type { ToolCtx } from '../mcpTools'
import { opt, str } from './toolArgs'
import { toolDoc } from '../../shared/agent/spec/toolDoc'
import { componentsGuide } from '../../notebook/blocks/catalog'
import { HIDDEN_FOR_MODEL, isHiddenPath, parseHide } from '../../shared/notebook/hiddenFields'
import { TOUCH } from '../../shared/agent/touches'

/** Rows of a trial query the AI sees (the rest — counted). */
const ROWS_SHOWN = 30
const CONN = { type: 'string', description: 'Имя подключения (db_connections)' } as const
/** A cell's text is cut after this many characters. */
const CELL_MAX = 200

const cell = (v: unknown) => {
  const t = v === null || v === undefined ? 'NULL' : typeof v === 'object' ? JSON.stringify(v) : String(v)
  return t.length > CELL_MAX ? `${t.slice(0, CELL_MAX)}…` : t
}

/** The person's databases: connections, schemas, a trial read-only query. */
export const toolModule: ToolModule = {
  area: 'terminal', about: 'базы данных: подключения, схема, запросы',
  tools: dbTools,
  rules: [{ id: 'term.db', text: 'Базы данных: блок ```sql db=<имя> — подключение только из db_connections, поля — из db_schema, запрос проверь db_query.' }],
}

/** The person's databases for the AI: the connections' names, a table's columns, a trial query (read-only). */
export function dbTools(c: ToolCtx): McpTool[] {
  return [
    {
      name: 'db_connections',
      touches: () => [{ kind: 'guide', op: 'read', ref: '', label: 'подключения к БД' }],
      access: 'read',
      description: toolDoc({ does: 'Подключения к базам данных пользователя («Базы данных»), все — только чтение', returns: 'имя (его пишут в блок ```sql db=<имя>), тип, база — без паролей; и как писать блок запроса', rules: ['term.db'] }),
      inputSchema: { type: 'object', properties: {} },
      run: async () => {
        const list = c.db.conns()
        const rows = list.map((x) => `- ${x.name} — ${x.kind}${x.database ? `, база ${x.database}` : ''}${x.host ? ` на ${x.host}` : x.file ? ` (${x.file})` : ''}${x.prod ? ' · ПРОД' : ''}`)
        return `${rows.length ? rows.join('\n') : 'Подключений нет — пользователь добавляет их в «Базы данных» (шестерёнка у блока SQL).'}\n\n${componentsGuide('sql')}`
      },
    },
    {
      name: 'db_schema',
      touches: (a) => [{ kind: 'search', op: 'read', ref: TOUCH.s(a.conn), label: `${TOUCH.s(a.conn)}${TOUCH.s(a.table) ? ` · ${TOUCH.s(a.table)}` : ' · таблицы'}` }],
      access: 'read',
      description: toolDoc({ does: 'Устройство базы подключения, как на ER-диаграмме', returns: 'таблицы; с table — её поля с типами', rules: ['term.db'] }),
      inputSchema: { type: 'object', properties: { conn: CONN, table: { type: 'string', description: 'Одна таблица (имя или schema.имя); пусто — список таблиц' } }, required: ['conn'] },
      run: async (a) => {
        const conn = str(a.conn, 'conn', 200)
        const s = await c.db.schema(conn)
        if ('error' in s) return `Ошибка: ${s.error}`
        const want = opt(a.table)?.toLowerCase()
        const full = (t: { schema?: string; name: string }) => (t.schema && t.schema !== s.defaultSchema ? `${t.schema}.${t.name}` : t.name)
        if (!want) return `Таблиц: ${s.tables.length}\n${s.tables.map(full).join(', ')}`
        const t = s.tables.find((x) => full(x).toLowerCase() === want || x.name.toLowerCase() === want)
        if (!t) return `Таблицы «${opt(a.table)}» нет. Похожие: ${s.tables.filter((x) => x.name.toLowerCase().includes(want)).map(full).slice(0, 20).join(', ') || '—'}`
        return `${full(t)}:\n${t.columns.map((col) => `- ${col.name}${col.type ? ` ${col.type}` : ''}`).join('\n')}`
      },
    },
    {
      name: 'db_query',
      touches: (a) => [{ kind: 'search', op: 'run', ref: TOUCH.s(a.conn), label: `${TOUCH.s(a.conn)}: ${TOUCH.cut(TOUCH.s(a.sql).replace(/\s+/g, ' '), 40)}` }],
      access: 'run',
      description: toolDoc({ does: 'Выполнить пробный запрос (только чтение) в подключении', when: 'проверить запрос перед тем, как вставить его в блок SQL', returns: `первые ${ROWS_SHOWN} строк`, rules: ['term.db', 'answer.hidden'] }),
      inputSchema: {
        type: 'object',
        properties: {
          conn: CONN,
          sql: { type: 'string' },
          hide: { type: 'string', description: 'Столбцы, скрытые от тебя, через запятую, как hide= блока SQL («email,id»; «*» — все значения): пользователь просит скрыть поля — передай их и сюда, и в блок' },
        },
        required: ['conn', 'sql'],
      },
      run: async (a) => {
        const r = await c.db.query(str(a.conn, 'conn', 200), str(a.sql, 'sql', 20_000))
        if (!r.ok || !r.run?.result) return `Ошибка: ${r.error ?? 'нет результата'}`
        const res = r.run.result
        const head = res.columns.map((x) => x.name).join(' | ')
        // (the columns asked hidden: their names kept, their values never shown)
        const hide = typeof a.hide === 'string' && a.hide.trim() ? parseHide(a.hide) : undefined
        const hidden = res.columns.map((x) => !!hide && isHiddenPath([x.name], hide))
        const rows = res.rows.slice(0, ROWS_SHOWN).map((row) => row.map((v, i) => (hidden[i] && v !== null ? HIDDEN_FOR_MODEL : cell(v))).join(' | '))
        const more = res.rows.length > ROWS_SHOWN || res.more ? `\n… строк больше, показаны первые ${ROWS_SHOWN}` : ''
        return `${head}\n${rows.join('\n')}${more}\n(${res.rows.length} строк, ${res.ms} мс)`
      },
    },
  ]
}

/** A trial query's own id (a run the store knows: stopped with the others when the app closes). */
export const trialRunId = () => `ai-${randomUUID()}`
