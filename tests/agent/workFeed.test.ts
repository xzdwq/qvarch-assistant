import { describe, expect, it } from 'vitest'
import { TurnFeed } from '../../src/main/agent/turnFeed'
import { ClaudeStream } from '../../src/shared/agent/claudeStream'
import type { ModelTrace } from '../../src/shared/agent/agentLoop'
import { docTurnOf } from '../../src/shared/agent/docAi'
import { modelText, type TrajStep } from '../../src/shared/agent/trajectory'
import { stepParts, turnLogOf } from '../../src/shared/agent/turnLog'
import { itemsOfSteps, itemsOfTrace, itemsShown, thoughtFor, turnMemo, withItem, type WorkItem } from '../../src/shared/agent/workFeed'

const steps: TrajStep[] = [
  { kind: 'user', at: 0, ms: 0, text: 'вопрос' },
  { kind: 'model', at: 0, ms: 3000, text: 'смотрю', thought: 'надо найти' },
  { kind: 'tool', at: 3000, ms: 10, tool: 'notes_search', text: '{}', result: 'нашёл' },
  { kind: 'model', at: 3010, ms: 500, text: modelText('', 1) },
  { kind: 'tool', at: 3510, ms: 10, tool: 'doc_read', text: '{}', result: 'нет', failed: true },
  { kind: 'model', at: 3520, ms: 2000, text: 'итог', thought: 'всё ясно' },
  { kind: 'answer', at: 5520, ms: 0, text: 'итог' },
]

describe('an agent’s work as its chat shows it', () => {
  it('from the turn’s record: reasoning, words between the tools, tools; the answer is not work', () => {
    expect(itemsOfSteps(steps).map((i) => [i.kind, i.text, i.state])).toEqual([
      ['thought', 'надо найти', 'ok'],
      ['words', 'смотрю', 'ok'],
      ['tool', '{}', 'ok'],
      ['tool', '{}', 'fail'],
      ['thought', 'всё ясно', 'ok'],
    ])
  })
  it('the setting: nothing, the tools, all', () => {
    const all = itemsOfSteps(steps)
    expect(itemsShown(all, 'none')).toEqual([])
    expect(itemsShown(all, 'tools').map((i) => i.kind)).toEqual(['tool', 'tool'])
    expect(itemsShown(all, 'all')).toHaveLength(5)
    expect(itemsOfTrace([{ tool: 'a', args: '{}', ok: false, result: 'нет' }])).toEqual([{ id: 0, kind: 'tool', state: 'fail', text: '{}', tool: 'a', result: 'нет' }])
  })
  it('a message remembers its turn only when the record says more', () => {
    expect(turnMemo('t', steps)).toEqual({ turn: 't', thoughtMs: 5000 })
    expect(turnMemo('t', steps.filter((s) => s.kind !== 'model'))).toBeUndefined()
    expect(thoughtFor(400)).toBe('Рассуждал меньше секунды')
    expect(thoughtFor(75_000)).toBe('Рассуждал 1 мин 15 с')
  })
  it('the reasoning stays with the owner: in the record, never in the journal everyone of a note gets', () => {
    const shared = docTurnOf({ id: 't', at: 0, ms: 1, agent: 'a', owner: 'o', asker: 'x', question: 'q', trace: [], wrote: 0, steps })
    expect(JSON.stringify(shared)).not.toContain('надо найти')
    const log = turnLogOf({ id: 't', at: 0, system: '', prompt: '', steps })!
    expect(log.steps[1].thought).toBe('надо найти')
    expect(stepParts(shared.steps![1], log.steps[1], log).parts.map((p) => p.what)).toEqual(['рассуждения', 'слова модели'])
  })
})

describe('the work told as it goes', () => {
  const feed = () => {
    let items: WorkItem[] = []
    return { f: new TurnFeed((i) => (items = withItem(items, i))), now: () => items }
  }
  it('a tool begun, then ended in its place; the last words (the answer) are not told', () => {
    const { f, now } = feed()
    f.model({ thought: 'думаю', text: 'ищу', calls: 1, ms: 5 })
    const end = f.tool('notes_search', '{}')
    expect(now().at(-1)).toMatchObject({ kind: 'tool', state: 'run' })
    end('есть', false)
    f.model({ text: 'ответ', calls: 0, ms: 5 })
    expect(now().map((i) => [i.kind, i.state])).toEqual([['thought', 'ok'], ['words', 'ok'], ['tool', 'ok']])
  })
  it('the AI’s own tools: paired by their call, one told only at its end — shown whole', () => {
    const { f, now } = feed()
    f.remoteBegun({ key: 'a', name: 'Read', args: '1' })
    f.remoteBegun({ key: 'b', name: 'Read', args: '2' })
    f.remoteEnded({ key: 'b', name: 'Read', args: '2', result: 'два', at: 0, ms: 1 })
    f.remoteEnded({ name: 'web', result: 'x', failed: true, at: 0, ms: 1 })
    expect(now().map((i) => [i.tool, i.text, i.state])).toEqual([['Read', '1', 'run'], ['Read', '2', 'ok'], ['web', '', 'fail']])
  })
  it('a huge text is told cut', () => {
    const { f, now } = feed()
    f.tool('a', '{}')('я'.repeat(50_000), false)
    expect(now()[0].result!.length).toBeLessThan(3000)
  })
})

describe('Claude Code’s stream: its model’s steps', () => {
  const says = (content: unknown[], parent: string | null = null) => `${JSON.stringify({ type: 'assistant', parent_tool_use_id: parent, message: { content } })}\n`
  it('reasoning and words up to a tool (ours too) — a step; the answer — the last; a sub-agent’s and hidden ones — none', () => {
    let t = 0
    const got: ModelTrace[] = []
    const begun: string[] = []
    const s = new ClaudeStream(() => t, { onModel: (m) => got.push(m), onBegun: (b) => begun.push(b.name) })
    s.feed(says([{ type: 'thinking', thinking: 'думаю' }]) + says([{ type: 'thinking', thinking: 'чужое' }], 'x'))
    t = 100
    s.feed(says([{ type: 'text', text: 'ищу' }]) + says([{ type: 'tool_use', id: '1', name: 'mcp__qvarch__notes_search', input: {} }]) + says([{ type: 'tool_use', id: '2', name: 'Grep', input: {} }]))
    t = 500
    s.feed(`${JSON.stringify({ type: 'user', message: { content: [{ type: 'tool_result', tool_use_id: '1', content: 'x' }] } })}\n`)
    t = 700
    s.feed(says([{ type: 'thinking', thinking: '' }, { type: 'text', text: 'итог' }]) + `${JSON.stringify({ type: 'result', result: 'итог' })}\n`)
    s.end()
    expect(got).toEqual([
      { thought: 'думаю', text: 'ищу', calls: 1, ms: 100 },
      { text: 'итог', calls: 0, ms: 200 },
    ])
    expect(begun).toEqual(['Grep'])
  })
})
