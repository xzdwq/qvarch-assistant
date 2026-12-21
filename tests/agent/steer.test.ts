import { describe, expect, it } from 'vitest'
import { STEER_MAX, agentStatusText, joinsTurn, steerText, takeSteer, roomWorking } from '../../src/shared/agent/steer'

describe('joinsTurn', () => {
  it('the same agent called by the same caller joins the turn going on', () => {
    expect(joinsTurn({ agent: 'a', caller: 'owner' }, { agent: 'a', caller: 'owner' })).toBe(true)
    expect(joinsTurn({ agent: 'a', caller: 'other' }, { agent: 'a', caller: 'other' })).toBe(true)
  })
  it("another person's message never joins the owner's turn (its rights are not theirs), nor the other way", () => {
    expect(joinsTurn({ agent: 'a', caller: 'owner' }, { agent: 'a', caller: 'other' })).toBe(false)
    expect(joinsTurn({ agent: 'a', caller: 'other' }, { agent: 'a', caller: 'owner' })).toBe(false)
  })
  it('another agent, or no turn — a turn of its own', () => {
    expect(joinsTurn({ agent: 'a', caller: 'owner' }, { agent: 'b', caller: 'owner' })).toBe(false)
    expect(joinsTurn(undefined, { agent: 'a', caller: 'owner' })).toBe(false)
  })
})

describe('the line over the chat input', () => {
  it('thinks, calls a tool, waits for a yes', () => {
    expect(agentStatusText({ name: 'ИИ' })).toBe('ИИ думает…')
    expect(agentStatusText({ name: 'ИИ', tool: 'page_click' })).toBe('ИИ вызывает page_click…')
    expect(agentStatusText({ name: 'ИИ', tool: 'page_eval', waiting: true })).toBe('ИИ ждёт подтверждения')
  })
})

describe('messages to a turn going on', () => {
  it('a message as the model reads it', () => {
    expect(steerText('Виктор', 'лучше на втором сайте')).toBe('Новое сообщение от Виктор: лучше на втором сайте')
  })
  it('a long one cut', () => {
    expect(steerText('A', 'x'.repeat(STEER_MAX + 50)).length).toBeLessThanOrEqual(STEER_MAX + 'Новое сообщение от A: '.length + 1)
  })
  it('taken all at once, in order, the queue emptied; none — undefined', () => {
    const q = ['Новое сообщение от A: 1', 'Новое сообщение от B: 2']
    expect(takeSteer(q)).toBe('Новое сообщение от A: 1\nНовое сообщение от B: 2')
    expect(q).toEqual([])
    expect(takeSteer(q)).toBeUndefined()
  })
})

describe('roomWorking', () => {
  const w = (turn: string, name: string) => ({ room: 'r', agent: turn, name, turn, caller: 'owner' as const })
  it('none at work — none', () => {
    expect(roomWorking([], new Map())).toBeUndefined()
  })
  it('several agents: their names; one waiting for a yes outweighs a tool', () => {
    expect(roomWorking([w('a', 'Аня'), w('b', 'Боб')], new Map([['a', { tool: 'page_text' }], ['b', { waiting: true }]]))).toEqual({ name: 'Аня, Боб', waiting: true })
  })
  it('the first tool told; a step of another turn is not taken', () => {
    expect(roomWorking([w('a', 'Аня')], new Map([['x', { tool: 'kb_search' }]]))).toEqual({ name: 'Аня' })
    expect(roomWorking([w('a', 'Аня'), w('b', 'Аня')], new Map([['b', { tool: 'kb_search' }]]))).toEqual({ name: 'Аня', tool: 'kb_search' })
  })
})
