import { dayKey, MINUTE } from '../../shared/timeline'
import { findKind, isProductive } from '../../shared/kinds'
import { noteLinkUrl } from '../../shared/noteEvents'
import { WORK_PERIODS, workRange, workReport } from '../../notebook/blocks/work/model'
import type { McpTool } from '../mcp'
import type { ToolModule } from './toolModule'
import type { ToolCtx } from '../mcpTools'
import { OFFSET, offsetArg, opt } from './toolArgs'
import { toolDoc } from '../../shared/agent/spec/toolDoc'
import { dayArg } from './workKit'
import { lanesOf, laneWord } from '../../shared/tracker/shiftBlocks'
import { isAiDraft } from '../../shared/tracker/aiBlocks'
import { JIRA_KEY } from '../../shared/jira'
import { clipText } from '../../shared/agent/clip'
import { jiraIssueLink, jiraIssueText, type JiraCommentsRead } from '../../shared/agent/jiraIssueText'
import { TOUCH } from '../../shared/agent/touches'

const hm = (t: number) => new Date(t).toLocaleTimeString('ru-RU', { hour: '2-digit', minute: '2-digit' })
const hours = (ms: number) => `${Math.floor(ms / 3_600_000)} ч ${String(Math.round((ms % 3_600_000) / 60_000)).padStart(2, '0')} мин`
/** The days from — to (YYYY-MM-DD, inclusive; at most a year). */
function daysOf(from: string, to: string): string[] {
  const out: string[] = []
  const [y, m, d] = from.split('-').map(Number)
  for (let t = new Date(y, m - 1, d); dayKey(t.getTime()) <= to && out.length < 366; t.setDate(t.getDate() + 1)) out.push(dayKey(t.getTime()))
  return out
}

/** The person's work: tasks of Jira, the day's timeline, a period's totals, time kept. */
export const toolModule: ToolModule = {
  area: 'work', about: 'учёт времени, задачи Jira',
  tools: workTools,
  rules: [{ id: 'work.take', text: '«Взять в работу» — work_take: плашки-черновики задач на свободное рабочее время. Задачи в Jira (статус, поля, комментарии) не меняй.' }],
}

/** Jira's tasks and the work's time: a task read or found, the work of a day, the time kept. */
export function workTools(c: ToolCtx): McpTool[] {
  return [
    {
      name: 'jira_issue',
      touches: (a) => (TOUCH.s(a.key) ? TOUCH.jiraKey(TOUCH.s(a.key)) : [{ kind: 'search', op: 'search', ref: TOUCH.s(a.query), label: `Jira «${TOUCH.cut(TOUCH.s(a.query), 30)}»` }]),
      access: 'read',
      description: toolDoc({
        does: 'Прочитать задачу Jira целиком (как она в Jira сейчас; любую — и закрытую, и другого проекта) или найти по тексту среди синхронизированных',
        returns: 'название, статус, исполнитель и постановщик (подписаны), родитель, описание (Markdown) и комментарии',
        rules: ['work.take'],
      }),
      inputSchema: { type: 'object', properties: { key: { type: 'string', description: 'KEY-123' }, query: { type: 'string', description: 'Без ключа — поиск по названию / описанию' }, offset: OFFSET } },
      run: async (a) => {
        const key = opt(a.key)?.toUpperCase()
        if (key) {
          if (!JIRA_KEY.test(key)) throw new Error(`Не ключ задачи: «${key}» (вид KEY-123)`)
          const i = await c.issueNow(key).catch(() => undefined)
          if (!i) return `Задачу ${key} не прочитать: её нет в синхронизации, а Jira не ответила (не подключена, нет доступа или такой задачи нет). Ссылка всё равно: ${jiraIssueLink(key, key)}`
          const comments: JiraCommentsRead = await c.issueComments(key).catch((e: unknown) => ({ error: e instanceof Error ? e.message : String(e) }))
          return clipText(`${i.stale ? 'Jira не ответила — задача из последней синхронизации, статус и исполнитель могли измениться\n\n' : ''}${jiraIssueText(i, comments)}`, offsetArg(a.offset))
        }
        const q = opt(a.query)
        if (!q) throw new Error('Нужен key или query')
        const list = c.findIssues(q)
        return list.length ? list.map((i) => `${jiraIssueLink(i.key, i.summary)} (${i.status})`).join('\n') : 'Ничего не найдено'
      },
    },
    {
      name: 'work_today',
      touches: (a) => [{ kind: 'work', op: 'read', ref: TOUCH.s(a.day), label: TOUCH.s(a.day) ? `работа ${TOUCH.s(a.day)}` : 'работа сегодня' }],
      access: 'read',
      description: toolDoc({ does: 'Плашки таймлайна дня', returns: 'id, время, ссылка на событие для документа, задача, ряд, чья (Outlook, черновик ИИ)', rules: ['work.lanes'] }),
      inputSchema: { type: 'object', properties: { ...dayArg } },
      run: async (a) => {
        const day = opt(a.day) ?? dayKey(Date.now())
        const es = [...c.day(day).entries].sort((x, y) => x.start - y.start)
        const lanes = lanesOf(es)
        const rows = es.map((e) => `${e.id}: ${hm(e.start)}–${hm(e.end)} [${e.label.replace(/[[\]]/g, ' ')}](${noteLinkUrl({ kind: 'event', day, id: e.id })})${e.task ? ` [${e.task.key}]` : ''}${laneWord(lanes.get(e.id))}${e.outlook ? ' (Outlook)' : isAiDraft(e) ? ' (черновик ИИ)' : ''}`)
        const parallel = Math.max(0, ...lanes.values())
        return es.length ? `${parallel ? `Параллельных рядов: ${parallel} (lane 1…${parallel}; без пометки — основной ряд, lane 0)\n` : ''}${rows.join('\n')}` : `${day}: записей нет`
      },
    },
    {
      name: 'work_period',
      touches: (a) => [{ kind: 'work', op: 'read', ref: TOUCH.s(a.period), label: `работа: ${TOUCH.s(a.period) || [TOUCH.s(a.from), TOUCH.s(a.to)].join('–')}` }],
      access: 'read',
      description: toolDoc({ does: 'Итоги работы за период', not: 'показа итогов в документе — там компонент work', returns: 'всего, по дням, по видам, по задачам и готовый компонент work для документа' }),
      inputSchema: { type: 'object', properties: { period: { type: 'string', enum: WORK_PERIODS.map((p) => p.id) }, from: { type: 'string', description: 'custom: YYYY-MM-DD' }, to: { type: 'string', description: 'custom: YYYY-MM-DD' } } },
      run: async (a) => {
        const period = WORK_PERIODS.find((p) => p.id === opt(a.period))?.id ?? (opt(a.from) ? 'custom' : 'this-week')
        const range = workRange({ period, view: 'table', from: opt(a.from), to: opt(a.to) })
        const kinds = c.kinds()
        const days = daysOf(range.from, range.to).map((day) => ({ day, entries: c.day(day).entries.map((e) => ({ id: e.id, kind: e.kind, label: e.label, task: e.task?.key, start: e.start, end: e.end })) }))
        const r = workReport(days, (k) => isProductive(kinds, k))
        const tasks = new Map<string, number>()
        for (const d of r.days) for (const it of d.items) if (it.task) tasks.set(it.task, (tasks.get(it.task) ?? 0) + it.end - it.start)
        return [
          `Период ${range.from} — ${range.to}: всего ${hours(r.total)}`,
          `По дням: ${r.days.map((d) => `${d.day} ${hours(d.total)}`).join('; ') || 'нет работы'}`,
          `По видам: ${r.byKind.map((k) => `${findKind(kinds, k.kind).label} ${hours(k.ms)} (${k.count})`).join('; ') || '—'}`,
          `По задачам: ${[...tasks].sort((x, y) => y[1] - x[1]).map(([key, ms]) => `${jiraIssueLink(key, c.issue(key)?.summary ?? key)} ${hours(ms)}`).join('; ') || '—'}`,
          `В документ: \`\`\`work\nperiod: ${period}${period === 'custom' ? `\nfrom: ${range.from}\nto: ${range.to}` : ''}\nview: table\n\`\`\``,
        ].join('\n')
      },
    },
    {
      name: 'work_track',
      touches: (a) => [{ kind: 'work', op: 'write', ref: TOUCH.s(a.key), label: TOUCH.s(a.label) || TOUCH.s(a.key) || 'работа' }],
      access: 'write',
      description: toolDoc({
        does: 'Учесть время своей работы: запись сегодня по этой задаче или с этим названием, идущую или законченную не больше 30 минут назад, продлить до текущего времени, иначе создать от текущего момента (15 мин); ничего не удаляет и не переносит',
        when: 'в начале работы и время от времени, пока работаешь',
        returns: 'запись как стала',
      }),
      inputSchema: { type: 'object', properties: { key: { type: 'string', description: 'Ключ задачи Jira' }, label: { type: 'string', description: 'Что делается, например «Автотесты ABC-123»' } } },
      run: async (a) => {
        const key = opt(a.key)?.toUpperCase()
        const issue = key ? c.issue(key) : undefined
        const label = opt(a.label) ?? (key ? `${key} · автотесты` : '')
        if (!label) throw new Error('Нужен key или label')
        const now = Date.now()
        const day = dayKey(now)
        const step = 5 * MINUTE
        const up = Math.ceil(now / step) * step
        const mine = c
          .day(day)
          .entries.filter((e) => !e.outlook && (key ? e.task?.key === key : e.label === label))
          .sort((x, y) => y.end - x.end)[0]
        if (mine && mine.start <= now && now - mine.end <= 30 * MINUTE) {
          if (mine.end >= up) return `Запись «${mine.label}» уже идёт до ${hm(mine.end)}`
          const e = c.saveEntry(day, { ...mine, end: up }, { overlap: true })
          return `Продлено: «${e.label}» ${hm(e.start)}–${hm(e.end)}`
        }
        const start = Math.floor(now / step) * step
        const e = c.saveEntry(day, { start, end: start + 15 * MINUTE, kind: 'task', label, source: 'ai', ...(key ? { task: { key, summary: issue?.summary ?? label } } : {}) }, { overlap: true })
        return `Создано: «${e.label}» ${hm(e.start)}–${hm(e.end)}${key ? ` [${key}]` : ''}`
      },
    },
  ]
}
