import { describe, expect, it } from 'vitest'
import { ownChatRooms } from '../../src/shared/agent/ownChats'
import { APP_SECTIONS, isAppSection } from '../../src/shared/appSections'
import type { ChatMessage, ChatRoom } from '../../src/shared/transport/chat'

const me = { id: 'me', name: 'Я' } as ChatRoom['members'][number]
const msg = (room: string, at: number) => ({ room, seq: 1, id: `${room}-m`, author: me, at, text: 'x' }) as ChatMessage
const room = (id: string, extra: Partial<ChatRoom> = {}): ChatRoom => ({ id, title: id, members: [me], lastSeq: 1, readSeq: 1, ...extra })

describe('agent: own chats', () => {
  const local = room('local', { last: msg('local', 10) })
  const marked = room('marked', { last: msg('marked', 30) })
  const inNote = room('inNote', { space: 's1', last: msg('inNote', 40) })
  const orphan = room('orphan', { last: msg('orphan', 50) })
  const silent = room('silent')
  const rooms = [local, marked, inNote, orphan, silent]
  const own = new Set(['marked', 'silent'])
  const isLocal = (id: string) => id === 'local'

  it('takes local chats and marked rooms, newest first, the ones with no message last', () => {
    expect(ownChatRooms(rooms, own, isLocal).map((r) => r.id)).toEqual(['marked', 'local', 'silent'])
  })
  it('leaves out a room of a note and a room whose note was deleted (not marked)', () => {
    const ids = ownChatRooms(rooms, own, isLocal).map((r) => r.id)
    expect(ids).not.toContain('inNote')
    expect(ids).not.toContain('orphan')
  })
})

describe('app sections', () => {
  it('knows every section of the window and nothing else', () => {
    expect(APP_SECTIONS).toContain('browser')
    expect(isAppSection('settings')).toBe(true)
    expect(isAppSection('nope')).toBe(false)
    expect(isAppSection(3)).toBe(false)
  })
})
