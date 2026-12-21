import { randomUUID } from 'node:crypto'
import { dayKey, dayStart, scheduleRanges } from '../../shared/timeline'
import { PLAN_BLOCK_MIN, planSpan, planTaskBlocks } from '../../shared/tracker/taskPlan'
import { canAiEdit, parseDayKey, parseDayTime } from '../../shared/tracker/aiBlocks'
import { ACTIVITY_SOURCE_LABEL, activityByHour, pulseByHour } from '../../shared/tracker/activity'
import { hhmm, placeBlock } from '../../shared/tracker/freeSlots'
import type { Entry, LocalTask } from '../../shared/types'
import type { McpTool } from '../mcp'
import type { ToolCtx } from '../mcpTools'
import { opt, str } from './toolArgs'

const LOCAL_TASK_STATUSES = ['todo', 'progress', 'review', 'done'] as const satisfies ReadonlyArray<LocalTask['status']>
const dayArg = { day: { type: 'string', description: 'YYYY-MM-DD; не задан — сегодня' } }
const blockProps = {
  kind: { type: 'string', description: 'вид плашки (id из списка видов)' },
  label: { type: 'string' },
  description: { type: 'string' },
  task: { type: 'string', description: 'ключ задачи: Jira или своей (Q-n)' },
}

/**
 * «Моя работа» for the AI: blocks placed on the free time of a day (its own drafts — changed only until the person
 * touches them), own tasks made and listed, tasks taken into work (their blocks).
 */
export function workPlanTools(c: ToolCtx): McpTool[] {
  /** A task key as a block / the day refers to it: the Jira task's or the own task's title. */
  function taskOf(key: string): { key: string; summary: string } {
    const k = key.trim().toUpperCase()
    const own = c.tasks().find((t) => t.key?.toUpperCase() === k)
    const summary = own?.title ?? c.issue(k)?.summary
    if (summary === undefined) throw new Error(`Нет задачи ${k} — свои: task_list, Jira: jira_issue`)
    return { key: own?.key ?? k, summary }
  }
  function kindOf(v: unknown): string {
    const id = str(v, 'kind', 100)
    const kinds = c.kinds()
    if (!kinds.some((k) => k.id === id)) throw new Error(`Нет вида «${id}» — есть: ${kinds.map((k) => `${k.id} (${k.label})`).join(', ')}`)
    return id
  }
  // (a day the model names is validated: a day keyed «tomorrow» must not be written)
  const dayOf = (v: unknown) => {
    const day = opt(v)
    return day ? parseDayKey(day) : dayKey(Date.now())
  }
  const said = (e: Entry) => `${e.id}: ${hhmm(e.start)}–${hhmm(e.end)} «${e.label}»${e.task ? ` [${e.task.key}]` : ''}`

  return [
    {
      name: 'activity_day',
      access: 'read',
      description:
        'История дня по часам — чтобы заполнить плашки занятости: открытые сайты, правки заметок, запуски, команды терминала, встречи, ходы ИИ (только названия), часы с вводом с клавиатуры / мыши и уже стоящие плашки. Потом work_block_add на свободное время.',
      inputSchema: { type: 'object', properties: dayArg },
      run: async (a) => {
        const day = dayOf(a.day)
        const d = c.day(day)
        const hours = activityByHour(c.activityDay(day), day)
        const input = pulseByHour(d.pulse ?? [])
        const blocks = [...d.entries].sort((x, y) => x.start - y.start)
        const h2 = (h: number) => `${String(h).padStart(2, '0')}:00`
        return [
          `${day}. Плашки: ${blocks.map(said).join('; ') || 'нет'}`,
          `Ввод был в часы: ${input.map(h2).join(', ') || 'нет данных'}`,
          ...hours.map((h) => `${h2(h.hour)}\n${h.items.map((i) => `  - ${ACTIVITY_SOURCE_LABEL[i.source]}: ${i.title}${i.count > 1 ? ` ×${i.count}` : ''}${i.ref && i.source === 'site' ? ` (${i.ref})` : ''}`).join('\n')}${h.more ? `\n  - …ещё ${h.more}` : ''}`),
          hours.length ? '' : 'Событий за день нет (журнал — в настройках: «Журнал дня для ИИ»).',
        ]
          .filter(Boolean)
          .join('\n')
      },
    },
    {
      name: 'work_block_add',
      access: 'write',
      description:
        'Плашка занятости на день по времени HH:MM. Занятое время не трогается: плашка ложится только в свободные куски (каждый не короче 5 мин). Плашка — черновик ИИ: её можно менять (work_block_edit), пока пользователь её не тронул.',
      inputSchema: { type: 'object', properties: { ...dayArg, start: { type: 'string', description: 'HH:MM' }, end: { type: 'string', description: 'HH:MM (24:00 — конец дня)' }, ...blockProps }, required: ['start', 'end', 'kind', 'label'] },
      run: async (a) => {
        const day = dayOf(a.day)
        const placed = placeBlock(c.day(day).entries, parseDayTime(day, str(a.start, 'start', 10)), parseDayTime(day, str(a.end, 'end', 10)))
        if ('error' in placed) throw new Error(placed.error)
        const task = opt(a.task) ? taskOf(String(a.task)) : undefined
        const base = { kind: kindOf(a.kind), label: str(a.label, 'label', 300), description: opt(a.description), source: 'ai' as const, aiDraft: true as const, ...(task ? { task } : {}) }
        const made = placed.pieces.map((p) => c.saveEntry(day, { ...base, start: p.start, end: p.end }, { overlap: true }))
        return `${day}: ${made.map(said).join('; ')}`
      },
    },
    {
      name: 'work_block_edit',
      access: 'write',
      description: 'Изменить свою плашку-черновик (созданную work_block_add и не тронутую пользователем): время, вид, название, описание, задачу. Новое время должно быть свободно целиком.',
      inputSchema: { type: 'object', properties: { id: { type: 'string' }, ...dayArg, start: { type: 'string' }, end: { type: 'string' }, ...blockProps }, required: ['id'] },
      run: async (a) => {
        const day = dayOf(a.day)
        const id = str(a.id, 'id', 100)
        const entries = c.day(day).entries
        const e = entries.find((x) => x.id === id)
        if (!e) throw new Error(`Нет плашки ${id} за ${day} — список: work_today`)
        if (!canAiEdit(e)) throw new Error('Эту плашку сделал или уже поправил пользователь — ИИ её не меняет')
        const start = opt(a.start) ? parseDayTime(day, String(a.start)) : e.start
        const end = opt(a.end) ? parseDayTime(day, String(a.end)) : e.end
        if (start !== e.start || end !== e.end) {
          const placed = placeBlock(
            entries.filter((x) => x.id !== id),
            start,
            end,
          )
          if ('error' in placed) throw new Error(placed.error)
          if (placed.pieces.length !== 1 || placed.pieces[0].start !== start || placed.pieces[0].end !== end) throw new Error(`Время ${hhmm(start)}–${hhmm(end)} свободно не целиком — свободные куски:${placed.pieces.map((p) => `${hhmm(p.start)}–${hhmm(p.end)}`).join(', ')}`)
        }
        const task = a.task === '' ? undefined : opt(a.task) ? taskOf(String(a.task)) : e.task
        const next: Entry = { ...e, start, end, kind: a.kind === undefined ? e.kind : kindOf(a.kind), label: opt(a.label) ?? e.label, description: a.description === undefined ? e.description : opt(a.description), task }
        if (!next.task) delete next.task
        if (!next.description) delete next.description
        return `Изменено: ${said(c.saveEntry(day, next, { overlap: true }))}`
      },
    },
    {
      name: 'task_add',
      access: 'write',
      description: 'Своя задача в «Моей работе» (получит номер Q-n): название, описание, срок YYYY-MM-DD, проект.',
      inputSchema: { type: 'object', properties: { title: { type: 'string' }, description: { type: 'string' }, due: { type: 'string', description: 'YYYY-MM-DD' }, project: { type: 'string' } }, required: ['title'] },
      run: async (a) => {
        const due = opt(a.due)
        if (due && !/^\d{4}-\d{2}-\d{2}$/.test(due)) throw new Error(`Срок — YYYY-MM-DD, а не «${due}»`)
        const t = c.saveTask({ id: randomUUID(), title: str(a.title, 'title', 300), description: opt(a.description), due, project: opt(a.project), status: 'todo', created: Date.now() })
        return `Создана ${t.key}: «${t.title}»`
      },
    },
    {
      name: 'task_list',
      access: 'read',
      description: `Свои задачи «Моей работы» (Q-n). status — ${LOCAL_TASK_STATUSES.join(' | ')}; не задан — все, кроме done.`,
      inputSchema: { type: 'object', properties: { status: { type: 'string', enum: [...LOCAL_TASK_STATUSES] } } },
      run: async (a) => {
        const st = opt(a.status)
        const list = c.tasks().filter((t) => (st ? t.status === st : t.status !== 'done'))
        return list.length ? list.map((t) => `- ${t.key} [${t.status}] ${t.title}${t.due ? ` · срок ${t.due}` : ''}${t.project ? ` · ${t.project}` : ''}`).join('\n') : 'Задач нет'
      },
    },
    {
      name: 'work_take',
      access: 'write',
      description: `Взять задачи в работу на день (Jira-ключи и свои Q-n, по порядку): каждой, которой ещё нет на таймлайне дня, ставится плашка-черновик в ближайшее свободное рабочее время (сегодня — с текущего момента), minutes — её длина (по умолчанию ${PLAN_BLOCK_MIN}). Сами задачи в Jira не меняются.`,
      inputSchema: { type: 'object', properties: { ...dayArg, keys: { type: 'array', items: { type: 'string' } }, minutes: { type: 'number' } }, required: ['keys'] },
      run: async (a) => {
        const day = dayOf(a.day)
        const keys = Array.isArray(a.keys) ? a.keys.map(String).filter((k) => k.trim()) : []
        if (!keys.length) throw new Error('Нужны ключи задач (keys)')
        const tasks = keys.map(taskOf)
        const hours = scheduleRanges(day, c.schedule())
        const minutes = typeof a.minutes === 'number' ? Math.min(480, Math.max(15, Math.round(a.minutes))) : PLAN_BLOCK_MIN
        const plan = planTaskBlocks(c.day(day).entries, tasks.map((t) => t.key), planSpan(dayStart(day), hours, Date.now()), hours.lunch, minutes)
        const made = plan.placed.map((p) => {
          const task = tasks.find((t) => t.key === p.key)!
          return c.saveEntry(day, { start: p.start, end: p.end, kind: 'task', label: task.summary || task.key, task, source: 'ai', aiDraft: true }, { overlap: true })
        })
        return [
          made.length ? `${day}, плашки: ${made.map(said).join('; ')}` : plan.noTime.length ? '' : `${day}: все эти задачи уже на таймлайне`,
          plan.noTime.length ? `Без плашки (свободного рабочего времени не осталось): ${plan.noTime.join(', ')} — время можно дать work_block_add` : '',
        ]
          .filter(Boolean)
          .join('\n')
      },
    },
  ]
}
