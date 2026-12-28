import { writeFileSync } from 'node:fs'
import { join } from 'node:path'
import { afterEach, describe, expect, it } from 'vitest'
import { modelMask } from '../../src/main/agent/modelMask'
import { placeTools } from '../../src/main/agent/placeTools'
import { callerOf } from '../../src/main/agent/toolCaller'
import { turnTools, type TurnToolsCtx } from '../../src/main/agent/turnTools'
import type { McpTool } from '../../src/main/mcp'
import type { ToolCtx } from '../../src/main/mcpTools'
import { toolModule as notesModule } from '../../src/main/tools/notesTools'
import { RESULT_MAX } from '../../src/shared/agent/clip'
import { testDir } from '../testTemp'

/** A document of several parts, its lines uneven (a part ends on a line's end or in the middle of a long one). */
const LONG = Array.from({ length: 900 }, (_, i) => `строка ${i} ${'ж'.repeat((i * 37) % 260)}`).join('\n')
const tree = () => [{ path: 'Длинная.md', name: 'Длинная.md', dir: false, mtime: 0, ctime: 0 }]
const ui = async () => LONG

/** The turn's tools of an owner's chat in the note. */
const ofTurn = (messages: Array<{ name: string; text: string }> = [{ name: 'Я', text: 'вопрос' }], question = messages.length - 1): McpTool[] =>
  turnTools({
    req: { messages, question, links: [], caller: 'owner', surface: 'app' },
    turnDoc: { path: 'Длинная.md' },
    profile: { folders: [] },
    base: [],
    tree,
    ui,
  } as unknown as TurnToolsCtx)

/** A tool read to its end as the model does: by the offset each answer names; the parts joined. */
async function readWhole(tools: McpTool[], name: string, input: Record<string, unknown> = {}): Promise<{ text: string; parts: number }> {
  const call = callerOf(tools)
  let text = ''
  let offset = 0
  for (let parts = 1; parts < 50; parts++) {
    const out = await call({ name, input: { ...input, offset } })
    const more = /…обрезано: показано \d+–\d+ из \d+ символов, дальше — offset=(\d+)$/.exec(out)
    if (!more) return { text: text + out, parts }
    text += out.slice(0, more.index)
    expect(Number(more[1])).toBeGreaterThan(offset)
    offset = Number(more[1])
  }
  throw new Error('no end')
}

describe('a long text read in parts to its end is the text itself', () => {
  afterEach(() => modelMask.set([]))
  it('note_read, doc_read, link_read', async () => {
    const notes = notesModule.tools({ ui, tree } as unknown as ToolCtx)
    const note = await readWhole(notes, 'note_read', { path: 'Длинная' })
    expect(note.parts).toBeGreaterThan(2)
    expect(note.text).toBe(`${LONG}\n\n---\nБлоки: нет`)
    const doc = await readWhole(ofTurn(), 'doc_read')
    expect(doc.text).toBe(LONG)
    const link = await readWhole(ofTurn(), 'link_read', { link: '[[Длинная]]' })
    expect(link.text).toBe(`Заметка Длинная.md:\n${LONG}`)
  })
  it('fs_read and chat_history', async () => {
    const dir = testDir('paging-')
    writeFileSync(join(dir, 'a.txt'), LONG)
    expect((await readWhole(placeTools([dir]), 'fs_read', { path: 'a.txt' })).text).toBe(LONG)
    const messages = [...Array.from({ length: 40 }, (_, i) => ({ name: 'Я', text: `${i} ${'з'.repeat(2500)}` })), { name: 'Я', text: 'вопрос' }]
    const talk = await readWhole(ofTurn(messages), 'chat_history')
    expect(talk.text).toBe(messages.slice(0, 40).map((m) => `${m.name}: ${m.text}`).join('\n'))
  })
  it('chat_history gives what was written after the question too, never the question itself', async () => {
    const messages = ['раньше', 'вопрос', 'позже'].map((text) => ({ name: 'Я', text }))
    const call = callerOf(ofTurn(messages, 1))
    expect(await call({ name: 'chat_history', input: {} })).toBe('Я: раньше\nЯ: позже')
    expect(await call({ name: 'chat_history', input: { skip: 5 } })).toBe('Других сообщений нет')
  })
  it('a hidden value on the border of two parts is masked in both', async () => {
    const secret = 'S3CRET-VALUE-0123456789'
    modelMask.set([secret])
    const text = `${'x'.repeat(RESULT_MAX - 10)}${secret}${'y'.repeat(100)}`
    const notes = notesModule.tools({ ui: async () => text, tree } as unknown as ToolCtx)
    const { text: read } = await readWhole(notes, 'note_read', { path: 'Длинная' })
    expect(read).not.toContain('S3CRET')
    expect(read).not.toContain('0123456789')
  })
  it('a tool with no offset is not promised one', async () => {
    const tool: McpTool = { name: 't', access: 'read', description: '', inputSchema: { type: 'object', properties: {} }, run: async () => LONG }
    const out = await callerOf([tool])({ name: 't', input: {} })
    expect(out).not.toContain('offset')
    expect(out).toContain('сузь запрос')
    await expect(callerOf([tool])({ name: 'нет', input: {} })).rejects.toThrow('Нет инструмента')
  })
})
