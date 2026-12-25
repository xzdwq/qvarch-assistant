import { describe, expect, it } from 'vitest'
import { cleanProfile } from '../../src/shared/agent/profiles'
import { AGENT_PROVIDER_IDS, AGENT_PROVIDERS } from '../../src/shared/agent/providers'
import { isOwnThink, parseThinkJson, thinkSendOf, thinkText, withoutOwnThink, withThinkText, type ThinkChoice } from '../../src/shared/agent/thinkJson'
import { splitThink, thinkRefused, thinkWithToolsRefused, thoughtOf } from '../../src/shared/agent/thought'
import { cleanRoomPrefs, cleanWorkPrefs, thinkModeFor, withRoomPref } from '../../src/shared/agent/workPrefs'
import { readOpenAiReply } from '../../src/shared/agent/openaiWire'

const choiceOf = (r: ReturnType<typeof withThinkText>): ThinkChoice => {
  if ('error' in r) throw new Error(r.error)
  return r.choice
}

describe('the reasoning setting: the buttons and the JSON are one choice', () => {
  it('every ready JSON passes its own check and leads back to its button', () => {
    for (const id of AGENT_PROVIDER_IDS) {
      if (!AGENT_PROVIDERS[id].think) continue
      for (const mode of ['on', 'off'] as const) {
        const text = thinkText({}, id, mode)
        expect(parseThinkJson(text, id)).toHaveProperty('json')
        expect(choiceOf(withThinkText({}, id, 'model', text))).toEqual({ think: mode })
      }
    }
  })
  it('the JSON of the other button typed (its keys in another order) — that button; nothing left — as the model does', () => {
    expect(choiceOf(withThinkText({ think: 'on' }, 'anthropic', 'on', '{"thinking":{"type":"disabled"}}'))).toEqual({ think: 'off' })
    expect(choiceOf(withThinkText({}, 'anthropic', 'model', '{"thinking":{"display":"summarized","type":"adaptive"}}'))).toEqual({ think: 'on' })
    for (const empty of ['  ', '{}']) expect(choiceOf(withThinkText({ think: 'on' }, 'openai', 'on', empty))).toEqual({ think: 'model' })
  })
  it('another JSON — the person’s own for the button shown, sent as it is; the ready one can be put back', () => {
    const own = '{"reasoning":{"effort":"high"}}'
    const on = choiceOf(withThinkText({ think: 'on' }, 'openrouter', 'on', own))
    expect(on).toEqual({ think: 'on', thinkOn: own })
    expect(thinkSendOf(on, 'openrouter', 'on')).toEqual({ json: { reasoning: { effort: 'high' } }, own: true })
    expect(thinkSendOf(on, 'openrouter', 'off')?.own).toBe(false)
    expect(isOwnThink(on, 'on')).toBe(true)
    expect(thinkSendOf(withoutOwnThink(on, 'on'), 'openrouter', 'on')).toEqual({ json: { reasoning: { enabled: true } }, own: false })
    // shown nothing (as the model does) — it is what «on» sends; typed for «off» — stays there
    expect(choiceOf(withThinkText({}, 'openrouter', 'model', own))).toEqual({ think: 'on', thinkOn: own })
    expect(choiceOf(withThinkText({ think: 'off' }, 'openrouter', 'off', own))).toEqual({ think: 'off', thinkOff: own })
    // the ready one typed over it — the own one goes
    expect(choiceOf(withThinkText(on, 'openrouter', 'on', '{"reasoning":{"enabled":true}}'))).toEqual({ think: 'on' })
  })
  it('not JSON, not an object, a field the chat stands on — refused with why; Claude Code’s settings hold none of those', () => {
    expect(withThinkText({}, 'openai', 'on', '{oops')).toHaveProperty('error')
    expect(withThinkText({}, 'openai', 'on', '[1]')).toHaveProperty('error')
    expect(withThinkText({}, 'openai', 'on', '{"messages":[],"stream":true}')).toEqual({ error: expect.stringContaining('messages, stream') })
    expect(parseThinkJson('{"model":"x"}', 'claude-code')).toHaveProperty('json')
  })
  it('a harness has no ready JSON: nothing sent until the person writes one', () => {
    expect(thinkSendOf({ think: 'on' }, 'harness', 'on')).toBeUndefined()
    expect(thinkSendOf({ thinkOn: '{"a":1}' }, 'harness', 'on')).toEqual({ json: { a: 1 }, own: true })
  })
  it('as the model does — nothing is sent, whatever is written', () => {
    expect(thinkSendOf({ thinkOn: '{"a":1}' }, 'openai', 'model')).toBeUndefined()
  })
  it('kept in the profile; a broken one is not', () => {
    expect(cleanProfile({ provider: 'openai', think: 'on', thinkOn: '{"a":1}', thinkOff: '{oops' }, 'Я')).toMatchObject({ think: 'on', thinkOn: '{"a":1}' })
    const p = cleanProfile({ provider: 'openai', think: 'often', thinkOff: '{oops' }, 'Я')
    expect(p).not.toHaveProperty('think')
    expect(p).not.toHaveProperty('thinkOff')
  })
})

describe('for all chats and a chat’s own', () => {
  it('the chat’s, else the AI’s, else the one for all', () => {
    expect(thinkModeFor({ room: 'off', profile: 'on', all: 'model' })).toBe('off')
    expect(thinkModeFor({ profile: 'on', all: 'model' })).toBe('on')
    expect(thinkModeFor({ all: 'off' })).toBe('off')
  })
  it('a chat’s value set and taken back; unknown ones left out', () => {
    const own = withRoomPref(withRoomPref(undefined, 'show', 'none'), 'think', 'on')
    expect(own).toEqual({ show: 'none', think: 'on' })
    expect(withRoomPref(withRoomPref(own, 'show', undefined), 'think', undefined)).toBeUndefined()
    expect(cleanRoomPrefs({ show: 'x', think: 'off' })).toEqual({ think: 'off' })
    expect(cleanWorkPrefs(null)).toEqual({ show: 'all', think: 'model' })
  })
})

describe('the reasoning in a Chat Completions answer', () => {
  it('in the message’s field, whatever its name; goes back in the history as it came', () => {
    expect(thoughtOf({ reasoning: 'а' })).toBe('а')
    expect(thoughtOf({ reasoning_content: 'б' })).toBe('б')
    expect(thoughtOf({ reasoning_details: [{ type: 'reasoning.text', text: 'в' }, { type: 'reasoning.summary', summary: 'г' }, { type: 'reasoning.encrypted', data: 'x' }] })).toBe('вг')
    expect(thoughtOf({ content: 'ответ' })).toBe('')
    const details = [{ type: 'reasoning.text', text: 'думаю', signature: 's' }]
    const { step, message } = readOpenAiReply({ choices: [{ message: { role: 'assistant', content: 'ответ', reasoning: 'думаю', reasoning_details: details } }] })
    expect(step).toEqual({ text: 'ответ', thought: 'думаю', calls: [] })
    expect(message).toMatchObject({ reasoning: 'думаю', reasoning_details: details })
  })
  it('in tags before the answer: closed, cut off, with no opening tag; a tag inside an answer is the answer’s', () => {
    expect(splitThink('<think>\nдумаю\n</think>\n\nответ')).toEqual({ thought: 'думаю', text: 'ответ' })
    expect(splitThink('<think>думаю дол')).toEqual({ thought: 'думаю дол', text: '' })
    expect(splitThink('думаю\n</think>\n\nответ')).toEqual({ thought: 'думаю', text: 'ответ' })
    for (const plain of ['тег `<think>` закрывают `</think>`', 'закрывает `</think>` в строке', ' ответ ']) expect(splitThink(plain)).toEqual({ thought: '', text: plain })
  })
  it('a refusal of the setting told apart from other errors', () => {
    expect(thinkRefused(400, '"x" does not support thinking')).toBe(true)
    expect(thinkRefused(401, 'reasoning')).toBe(false)
    expect(thinkRefused(400, 'context length exceeded')).toBe(false)
    expect(thinkWithToolsRefused(400, 'Function tools with reasoning_effort are not supported')).toBe(true)
    expect(thinkWithToolsRefused(400, 'Unsupported parameter: reasoning_effort')).toBe(false)
  })
})
