import { dayEnd, dayStart } from '../../shared/timeline'
import { isAiDraft, parseDayTime } from '../../shared/tracker/aiBlocks'
import { hhmm, placeBlock } from '../../shared/tracker/freeSlots'
import { lanesOf, laneWord, shiftBlocks } from '../../shared/tracker/shiftBlocks'
import type { Entry } from '../../shared/types'
import type { McpTool } from '../mcp'
import type { ToolModule } from './toolModule'
import type { ToolCtx } from '../mcpTools'
import { opt, str } from './toolArgs'
import { dayArg, laneArg, laneOf, workKit } from './workKit'
import { toolDoc } from '../../shared/agent/spec/toolDoc'

const blockProps = {
  kind: { type: 'string', description: 'вид плашки (id из списка видов)' },
  label: { type: 'string' },
  description: { type: 'string' },
  task: { type: 'string', description: 'ключ задачи: Jira или своей (Q-n)' },
}

/** The ids the model gave (one or a list). */
function idsOf(v: unknown): string[] {
  const list = (Array.isArray(v) ? v : [v]).map((x) => String(x ?? '').trim()).filter(Boolean)
  if (!list.length) throw new Error('Нужны id плашек (ids) — список: work_today')
  return list
}

/** The blocks of the day's timeline: placed, changed, shifted, deleted. */
export const toolModule: ToolModule = {
  area: 'work', about: 'блоки времени в дне',
  tools: workBlockTools,
  rules: [
    {
      id: 'work.lanes',
      text: 'Таймлайн дня — ряды: 0 основной, 1, 2… параллельные (work_today). Поставить на время и подвинуть остальные — work_shift, потом work_block_add; переставить, сменить ряд — work_block_edit; удалить — work_block_delete.',
    },
  ],
}

/**
 * The timeline's blocks in the AI's hands: placed on a lane, changed, moved to another time or lane, shifted together
 * («push the rest»), deleted. The person's own blocks are changed too (deleting them asks first); Outlook meetings
 * and the time of calls / recordings are facts and stay.
 */
export function workBlockTools(c: ToolCtx): McpTool[] {
  const k = workKit(c)
  const block = (day: string, id: string): Entry => {
    const e = c.day(day).entries.find((x) => x.id === id)
    if (!e) throw new Error(`Нет плашки ${id} за ${day} — список: work_today`)
    return e
  }
  /** What stands in [start, end] on a lane (another block than `id`). */
  const inTheWay = (day: string, lane: number, start: number, end: number, id?: string) => {
    const entries = c.day(day).entries.filter((e) => e.id !== id)
    const lanes = lanesOf(entries)
    return entries.filter((e) => lanes.get(e.id) === lane && e.start < end && start < e.end)
  }
  const busyText = (list: Entry[]) => list.map((e) => `«${e.label}» ${hhmm(e.start)}–${hhmm(e.end)}`).join(', ')

  return [
    {
      name: 'work_block_add',
      access: 'write',
      description: toolDoc({
        does: 'Поставить плашку на таймлайн дня: без lane — в свободные куски основного ряда (каждый не короче 5 мин), с lane — время на этом ряду должно быть свободно целиком',
        not: 'вставки со сдвигом остальных — сначала work_shift',
        returns: 'поставленные плашки',
        rules: ['work.lanes'],
      }),
      inputSchema: { type: 'object', properties: { ...dayArg, start: { type: 'string', description: 'HH:MM' }, end: { type: 'string', description: 'HH:MM (24:00 — конец дня)' }, ...laneArg, ...blockProps }, required: ['start', 'end', 'kind', 'label'] },
      run: async (a) => {
        const day = k.dayOf(a.day)
        const start = parseDayTime(day, str(a.start, 'start', 10))
        const end = parseDayTime(day, str(a.end, 'end', 10))
        const lane = laneOf(a.lane)
        const task = opt(a.task) ? k.taskOf(String(a.task)) : undefined
        const base = { kind: k.kindOf(a.kind), label: str(a.label, 'label', 300), description: opt(a.description), source: 'ai' as const, aiDraft: true as const, ...(task ? { task } : {}) }
        let pieces: Array<{ start: number; end: number }>
        if (lane === undefined) {
          const placed = placeBlock(inTheWay(day, 0, dayStart(day), dayEnd(day)), start, end)
          if ('error' in placed) throw new Error(`${placed.error} (основной ряд; есть параллельные — lane, подвинуть — work_shift)`)
          pieces = placed.pieces
        } else {
          if (!(end > start)) throw new Error('Конец должен быть позже начала')
          const busy = inTheWay(day, lane, start, end)
          if (busy.length) throw new Error(`На ряду lane ${lane} занято: ${busyText(busy)} — другой ряд, другое время или work_shift`)
          pieces = [{ start, end }]
        }
        const made = pieces.map((p) => c.saveEntry(day, { ...base, start: p.start, end: p.end, lane: lane ?? 0 }, { overlap: true }))
        const said = k.saidIn(day)
        return `${day}: ${made.map(said).join('; ')}`
      },
    },
    {
      name: 'work_block_edit',
      access: 'write',
      description: toolDoc({ does: 'Изменить плашку дня (любую, кроме встречи Outlook); новое время на ряду должно быть свободно целиком (task "" — убрать задачу)', returns: 'плашка как стала', rules: ['work.lanes'] }),
      inputSchema: { type: 'object', properties: { id: { type: 'string' }, ...dayArg, start: { type: 'string', description: 'HH:MM' }, end: { type: 'string', description: 'HH:MM' }, ...laneArg, ...blockProps }, required: ['id'] },
      run: async (a) => {
        const day = k.dayOf(a.day)
        const e = block(day, str(a.id, 'id', 100))
        const start = opt(a.start) ? parseDayTime(day, String(a.start)) : e.start
        const end = opt(a.end) ? parseDayTime(day, String(a.end)) : e.end
        if (!(end > start)) throw new Error('Конец должен быть позже начала')
        const now = lanesOf(c.day(day).entries).get(e.id) ?? 0
        const lane = laneOf(a.lane) ?? now
        if (start !== e.start || end !== e.end || lane !== now) {
          const busy = inTheWay(day, lane, start, end, e.id)
          if (busy.length) throw new Error(`${hhmm(start)}–${hhmm(end)}${laneWord(lane)} занято: ${busyText(busy)} — другой ряд, другое время или work_shift`)
        }
        const task = a.task === '' ? undefined : opt(a.task) ? k.taskOf(String(a.task)) : e.task
        const next: Entry = { ...e, start, end, lane, kind: a.kind === undefined ? e.kind : k.kindOf(a.kind), label: opt(a.label) ?? e.label, description: a.description === undefined ? e.description : opt(a.description), task }
        if (!next.task) delete next.task
        if (!next.description) delete next.description
        const saved = c.saveEntry(day, next, { overlap: true })
        return `Изменено: ${k.saidIn(day)(saved)}`
      },
    },
    {
      name: 'work_shift',
      access: 'write',
      description: toolDoc({
        does: 'Сдвинуть плашки дня (каждая — на своём ряду); встречи Outlook, звонки и идущая запись не двигаются — наедет на них, ничего не сдвигается и сказано, на что',
        when: 'освободить место под задачу и подвинуть остальные',
        returns: 'сдвинутые плашки',
        rules: ['work.lanes'],
      }),
      inputSchema: {
        type: 'object',
        properties: {
          ...dayArg,
          minutes: { type: 'number', description: '+ позже, − раньше' },
          from: { type: 'string', description: 'HH:MM: все с этого времени (без ids)' },
          ids: { type: 'array', items: { type: 'string' }, description: 'Только эти' },
          lane: { ...laneArg.lane, description: `${laneArg.lane.description}; не задан — на всех` },
        },
        required: ['minutes'],
      },
      run: async (a) => {
        const day = k.dayOf(a.day)
        const minutes = Math.round(Number(a.minutes))
        if (!Number.isFinite(minutes) || Math.abs(minutes) > 24 * 60) throw new Error('minutes — число минут (±, до суток)')
        const ids = a.ids === undefined ? undefined : idsOf(a.ids)
        if (!ids && !opt(a.from)) throw new Error('Нужно from (HH:MM) или ids')
        const r = shiftBlocks(c.day(day).entries, { ids, from: ids ? undefined : parseDayTime(day, String(a.from)), lane: laneOf(a.lane) }, minutes, [dayStart(day), dayEnd(day)])
        if ('error' in r) throw new Error(r.error)
        c.putEntries(day, r.moved)
        const said = k.saidIn(day)
        return `${day}, сдвинуто на ${minutes > 0 ? '+' : ''}${minutes} мин: ${r.moved.sort((x, y) => x.start - y.start).map(said).join('; ')}`
      },
    },
    {
      name: 'work_block_delete',
      access: 'write',
      description: toolDoc({ does: 'Удалить плашки дня: черновики ИИ — сразу, плашки пользователя — после его подтверждения; встречи Outlook не удаляются' }),
      inputSchema: { type: 'object', properties: { ...dayArg, ids: { type: 'array', items: { type: 'string' } } }, required: ['ids'] },
      risk: (a) => {
        try {
          const day = k.dayOf(a.day)
          return idsOf(a.ids).every((id) => { const e = c.day(day).entries.find((x) => x.id === id); return !e || isAiDraft(e) }) ? 'write' : 'risky'
        } catch {
          return 'write'
        }
      },
      run: async (a) => {
        const day = k.dayOf(a.day)
        const list = idsOf(a.ids).map((id) => block(day, id))
        const outlook = list.filter((e) => e.outlook)
        if (outlook.length) throw new Error(`Встречи Outlook меняет только Outlook: ${outlook.map((e) => `«${e.label}»`).join(', ')} — ничего не удалено`)
        const said = k.saidIn(day)
        const text = list.map(said)
        for (const e of list) c.deleteEntry(day, e.id)
        return `${day}, удалено: ${text.join('; ')}`
      },
    },
  ]
}
