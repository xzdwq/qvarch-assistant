import { cronCheck, jobTitle, nextDue, type CronJob, type CronRun } from '../../shared/cronJobs'
import type { McpTool } from '../mcp'
import type { ToolModule } from './toolModule'
import type { ToolCtx } from '../mcpTools'
import { NOTE_PATH, noteArg, opt, str } from './toolArgs'
import { toolDoc } from '../../shared/agent/spec/toolDoc'

/** What a scheduled note is for the agent: its schedule in words, its next and last runs. */
const RUN_WORD: Record<CronRun['state'], string> = { ok: 'выполнен', error: 'ошибка', missed: 'пропущен' }
const when = (t: number) => new Date(t).toLocaleString('ru-RU', { day: '2-digit', month: '2-digit', hour: '2-digit', minute: '2-digit' })
function jobLine(j: CronJob): string {
  const c = cronCheck(j.expr, 1)
  const next = nextDue(j)
  const last = j.runs[0]
  return [
    `- id=${j.id} «${jobTitle(j)}» — ${j.note}`,
    `  ${j.expr}${c.ok ? ` (${c.words})` : ''} · ${j.on ? 'включено' : 'выключено'}${next ? ` · следующий ${when(next)}` : ''}`,
    last ? `  последний: ${when(last.at)} ${RUN_WORD[last.state]}${last.count && last.count > 1 ? ` ×${last.count}` : ''}${last.error ? ` — ${last.error}` : ''}` : '  ещё не запускалось',
  ].join('\n')
}
const CRON_ID = { type: 'string', description: 'id расписания (cron_list)' } as const
/** How a scheduled run goes and how it writes to a chat (said once: where a schedule is made). */
const SCHEDULE_GUIDE =
  'Запуск по расписанию = «Выполнить всё» заметки в фоне. В заметке при этом есть значение {{trigger}}: trigger.by — cron | hand | ai, trigger.cron — { title, expr }. Чтобы по расписанию написать в чат документа (и позвать ИИ): блок ```md template name=… chat``` — его текст (с {{ значениями }}, например из блока кода `return new Date().toLocaleString()`) уходит в чат при каждом выполнении; упоминание «@ИИ · Имя» в тексте зовёт этого ИИ, сообщение помечено «⏰ по расписанию».'

/** Notes run on a schedule. */
export const toolModule: ToolModule = { area: 'notebook', about: 'расписание запусков заметок', tools: cronTools }

/** Schedules: notes run by cron (list, made, changed, deleted, run now). */
export function cronTools(c: ToolCtx): McpTool[] {
  const jobOf = (id: string) => {
    const j = c.crons.list().find((x) => x.id === id)
    if (!j) throw new Error(`Нет расписания id=${id} — список: cron_list`)
    return j
  }
  return [
    {
      name: 'cron_list',
      access: 'read',
      description: toolDoc({ does: 'Все расписания заметок (cron)', returns: 'id, заметка, выражение и его смысл, включено ли, следующий и последний запуск (выполнен / ошибка / пропущен — приложение было закрыто)' }),
      inputSchema: { type: 'object', properties: {} },
      run: async () => (c.crons.list().length ? c.crons.list().map(jobLine).join('\n') : 'Расписаний нет'),
    },
    {
      name: 'cron_create',
      access: 'write',
      description: toolDoc({ does: `Поставить заметку на выполнение по расписанию. ${SCHEDULE_GUIDE}`, returns: 'созданное расписание' }),
      inputSchema: { type: 'object', properties: { path: NOTE_PATH, expr: { type: 'string', description: 'cron: 5 полей «мин час день месяц день_недели» (0 9 * * 1-5 — по будням в 9:00) или 6 с секундами первыми' }, title: { type: 'string', description: 'Название (пусто — имя заметки)' } }, required: ['path', 'expr'] },
      run: async (a) => {
        const expr = str(a.expr, 'expr', 200)
        const check = cronCheck(expr)
        if (!check.ok) throw new Error(`Неверное выражение: ${check.error}`)
        return `Создано:\n${jobLine(c.crons.save({ note: noteArg(c.tree, a.path), expr, title: opt(a.title) ?? '', on: true }))}`
      },
    },
    {
      name: 'cron_set',
      access: 'write',
      description: toolDoc({ does: 'Изменить расписание: включить / выключить, выражение, название', returns: 'расписание как стало' }),
      inputSchema: { type: 'object', properties: { id: CRON_ID, on: { type: 'boolean' }, expr: { type: 'string' }, title: { type: 'string' } }, required: ['id'] },
      run: async (a) => {
        const j = jobOf(str(a.id, 'id', 100))
        const expr = opt(a.expr)
        if (expr) {
          const check = cronCheck(expr)
          if (!check.ok) throw new Error(`Неверное выражение: ${check.error}`)
        }
        return jobLine(c.crons.save({ id: j.id, ...(typeof a.on === 'boolean' ? { on: a.on } : {}), ...(expr ? { expr } : {}), ...(typeof a.title === 'string' ? { title: a.title } : {}) }))
      },
    },
    {
      name: 'cron_delete',
      access: 'write',
      risk: 'risky',
      description: toolDoc({ does: 'Удалить расписание — после подтверждения пользователя; заметка остаётся' }),
      inputSchema: { type: 'object', properties: { id: CRON_ID }, required: ['id'] },
      run: async (a) => {
        const j = jobOf(str(a.id, 'id', 100))
        c.crons.remove(j.id)
        return `Удалено расписание «${jobTitle(j)}»`
      },
    },
    {
      name: 'cron_run',
      access: 'run',
      description: toolDoc({ does: 'Выполнить расписание сейчас, как по времени (trigger.by = cron), и дождаться итога', returns: 'выполнено или ошибка, за сколько; отчёт по блокам — note_results' }),
      inputSchema: { type: 'object', properties: { id: CRON_ID }, required: ['id'] },
      run: async (a) => {
        const r = await c.crons.runNow(jobOf(str(a.id, 'id', 100)).id)
        return `${RUN_WORD[r.state]}${r.ms !== undefined ? ` за ${Math.round(r.ms / 1000)} с` : ''}${r.error ? ` — ${r.error}` : ''}`
      },
    },
  ]
}
