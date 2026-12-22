import { randomUUID } from 'node:crypto'
import { dayStart, scheduleRanges } from '../../shared/timeline'
import { PLAN_BLOCK_MIN, planSpan, planTaskBlocks } from '../../shared/tracker/taskPlan'
import { ACTIVITY_SOURCE_LABEL, activityByHour, pulseByHour } from '../../shared/tracker/activity'
import type { LocalTask } from '../../shared/types'
import type { McpTool } from '../mcp'
import type { ToolModule } from './toolModule'
import type { ToolCtx } from '../mcpTools'
import { opt, str } from './toolArgs'
import { dayArg, workKit } from './workKit'
import { toolDoc } from '../../shared/agent/spec/toolDoc'

const LOCAL_TASK_STATUSES = ['todo', 'progress', 'review', 'done'] as const satisfies ReadonlyArray<LocalTask['status']>
const taskProps = { title: { type: 'string' }, description: { type: 'string' }, due: { type: 'string', description: 'Срок YYYY-MM-DD' }, project: { type: 'string' } }

/** A due day the model gave: YYYY-MM-DD, or none. */
function dueOf(v: unknown): string | undefined {
  const due = opt(v)
  if (due && !/^\d{4}-\d{2}-\d{2}$/.test(due)) throw new Error(`Срок — YYYY-MM-DD, а не «${due}»`)
  return due
}

/** Planning the work: the day's activity, own tasks, tasks taken into the day. */
export const toolModule: ToolModule = { area: 'work', about: 'задачи и активность за день', tools: workPlanTools }

/** «Моя работа» for the AI: the day's history, own tasks made, changed and listed, tasks taken into work (their blocks). */
export function workPlanTools(c: ToolCtx): McpTool[] {
  const k = workKit(c)
  return [
    {
      name: 'activity_day',
      access: 'read',
      description: toolDoc({
        does: 'История дня по часам',
        when: 'заполнить плашки занятости: потом work_block_add на свободное время',
        returns: 'открытые сайты, правки заметок, запуски, команды терминала, встречи, ходы ИИ (названия), часы с вводом с клавиатуры / мыши и уже стоящие плашки с их рядом',
        rules: ['work.lanes'],
      }),
      inputSchema: { type: 'object', properties: dayArg },
      run: async (a) => {
        const day = k.dayOf(a.day)
        const d = c.day(day)
        const hours = activityByHour(c.activityDay(day), day)
        const input = pulseByHour(d.pulse ?? [])
        const blocks = [...d.entries].sort((x, y) => x.start - y.start)
        const h2 = (h: number) => `${String(h).padStart(2, '0')}:00`
        return [
          `${day}. Плашки: ${blocks.map(k.saidIn(day)).join('; ') || 'нет'}`,
          `Ввод был в часы: ${input.map(h2).join(', ') || 'нет данных'}`,
          ...hours.map((h) => `${h2(h.hour)}\n${h.items.map((i) => `  - ${ACTIVITY_SOURCE_LABEL[i.source]}: ${i.title}${i.count > 1 ? ` ×${i.count}` : ''}${i.ref && i.source === 'site' ? ` (${i.ref})` : ''}`).join('\n')}${h.more ? `\n  - …ещё ${h.more}` : ''}`),
          hours.length ? '' : 'Событий за день нет (журнал — в настройках: «Журнал дня для ИИ»).',
        ]
          .filter(Boolean)
          .join('\n')
      },
    },
    {
      name: 'task_add',
      access: 'write',
      description: toolDoc({ does: 'Создать свою задачу в «Моей работе»', returns: 'её номер Q-n' }),
      inputSchema: { type: 'object', properties: taskProps, required: ['title'] },
      run: async (a) => {
        const t = c.saveTask({ id: randomUUID(), title: str(a.title, 'title', 300), description: opt(a.description), due: dueOf(a.due), project: opt(a.project), status: 'todo', created: Date.now() })
        return `Создана ${t.key}: «${t.title}»`
      },
    },
    {
      name: 'task_edit',
      access: 'write',
      description: toolDoc({ does: 'Изменить свою задачу (Q-n): заданные поля меняются, пустая строка — убрать описание / срок / проект', returns: 'задача как стала', rules: ['work.take'] }),
      inputSchema: { type: 'object', properties: { key: { type: 'string', description: 'Q-n' }, ...taskProps, status: { type: 'string', enum: [...LOCAL_TASK_STATUSES] } }, required: ['key'] },
      run: async (a) => {
        const key = str(a.key, 'key', 30).toUpperCase()
        const t = c.tasks().find((x) => x.key?.toUpperCase() === key)
        if (!t) throw new Error(`Нет своей задачи ${key} — список: task_list (задачи Jira ИИ не меняет)`)
        const status = LOCAL_TASK_STATUSES.find((s) => s === opt(a.status))
        if (opt(a.status) && !status) throw new Error(`Статус — ${LOCAL_TASK_STATUSES.join(' | ')}`)
        // (a field not given stays; an empty one is cleared)
        const keep = (f: 'description' | 'due' | 'project', v: string | undefined) => (a[f] === undefined ? t[f] : v)
        const next: LocalTask = { ...t, title: opt(a.title) ?? t.title, description: keep('description', opt(a.description)), due: keep('due', dueOf(a.due)), project: keep('project', opt(a.project)), status: status ?? t.status }
        const saved = c.saveTask(next)
        return `Изменена ${saved.key}: «${saved.title}» [${saved.status}]${saved.due ? ` · срок ${saved.due}` : ''}${saved.project ? ` · ${saved.project}` : ''}`
      },
    },
    {
      name: 'task_list',
      access: 'read',
      description: toolDoc({ does: 'Свои задачи «Моей работы» (Q-n)', returns: 'номер, статус, название, срок, проект' }),
      inputSchema: { type: 'object', properties: { status: { type: 'string', enum: [...LOCAL_TASK_STATUSES], description: 'Не задан — все, кроме done' } } },
      run: async (a) => {
        const st = opt(a.status)
        const list = c.tasks().filter((t) => (st ? t.status === st : t.status !== 'done'))
        return list.length ? list.map((t) => `- ${t.key} [${t.status}] ${t.title}${t.due ? ` · срок ${t.due}` : ''}${t.project ? ` · ${t.project}` : ''}`).join('\n') : 'Задач нет'
      },
    },
    {
      name: 'work_take',
      access: 'write',
      description: toolDoc({
        does: 'Взять задачи в работу на день: каждой, которой ещё нет на таймлайне, — плашка-черновик в ближайшее свободное рабочее время основного ряда (сегодня — с текущего момента)',
        not: 'конкретного времени — work_shift, потом work_block_add',
        returns: 'поставленные плашки',
        rules: ['work.take'],
      }),
      inputSchema: { type: 'object', properties: { ...dayArg, keys: { type: 'array', items: { type: 'string' }, description: 'Jira-ключи и свои Q-n, по порядку' }, minutes: { type: 'number', description: `Длина плашки (по умолчанию ${PLAN_BLOCK_MIN})` } }, required: ['keys'] },
      run: async (a) => {
        const day = k.dayOf(a.day)
        const keys = Array.isArray(a.keys) ? a.keys.map(String).filter((x) => x.trim()) : []
        if (!keys.length) throw new Error('Нужны ключи задач (keys)')
        const tasks = keys.map(k.taskOf)
        const hours = scheduleRanges(day, c.schedule())
        const minutes = typeof a.minutes === 'number' ? Math.min(480, Math.max(15, Math.round(a.minutes))) : PLAN_BLOCK_MIN
        const plan = planTaskBlocks(c.day(day).entries, tasks.map((t) => t.key), planSpan(dayStart(day), hours, Date.now()), hours.lunch, minutes)
        const made = plan.placed.map((p) => {
          const task = tasks.find((t) => t.key === p.key)!
          return c.saveEntry(day, { start: p.start, end: p.end, kind: 'task', label: task.summary || task.key, task, source: 'ai', aiDraft: true, lane: 0 }, { overlap: true })
        })
        const said = k.saidIn(day)
        return [
          made.length ? `${day}, плашки: ${made.map(said).join('; ')}` : plan.noTime.length ? '' : `${day}: все эти задачи уже на таймлайне`,
          plan.noTime.length ? `Без плашки (свободного рабочего времени не осталось): ${plan.noTime.join(', ')} — время можно дать work_block_add, освободить — work_shift` : '',
        ]
          .filter(Boolean)
          .join('\n')
      },
    },
  ]
}
