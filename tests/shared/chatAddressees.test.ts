import { describe, expect, it } from 'vitest'
import { addresseeIn, withAddressee } from '../../src/shared/transport/chatAddressees'
import { mentionsIn } from '../../src/shared/transport/chat'

const A = { id: 'dev1:a', name: 'Помощник', owner: 'dev1' }
const B = { id: 'dev1:b', name: 'Помощник Код', owner: 'dev1' }
const C = { id: 'dev2:c', name: 'Коллега', owner: 'dev2', open: true }
const ROOM = [A, B, C]

describe('the AI a chat’s messages go to', () => {
  it('the picked one while it may be called; gone or none — no one', () => {
    expect(addresseeIn('dev1:b', ROOM)).toBe(B)
    expect(addresseeIn('gone', ROOM)).toBeUndefined()
    expect(addresseeIn(undefined, ROOM)).toBeUndefined()
  })
  it('its mention goes in front and is seen as a mention', () => {
    const text = withAddressee('  посмотри это ', A, ROOM)
    expect(text).toBe('@Помощник посмотри это')
    expect(mentionsIn(text, ROOM)).toEqual([A.id])
  })
  it('the text wins: another agent called in it — that one only, once', () => {
    expect(withAddressee('@Коллега глянь', A, ROOM)).toBe('@Коллега глянь')
    expect(withAddressee('@Помощник Код глянь', A, ROOM)).toBe('@Помощник Код глянь')
    expect(withAddressee('вопрос @Помощник', A, ROOM)).toBe('вопрос @Помощник')
  })
  it('a person mentioned is no agent: the picked one is still called', () => {
    expect(withAddressee('@Анна как думаешь', A, ROOM)).toBe('@Помощник @Анна как думаешь')
  })
  it('none picked — the text as it is; an empty text — the mention alone', () => {
    expect(withAddressee(' как есть ', undefined, ROOM)).toBe(' как есть ')
    expect(withAddressee('', B, ROOM)).toBe('@Помощник Код')
  })
})
