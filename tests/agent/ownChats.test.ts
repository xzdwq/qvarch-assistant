import { describe, expect, it } from 'vitest'
import { chatGroups, inPanelOrder, ownChatRooms, withPin } from '../../src/shared/agent/ownChats'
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

describe('agent: the panel order', () => {
  const rows = ['a', 'b', 'c', 'd', 'e'].map((id) => ({ id }))
  const rank = (r: { id: string }) => ({ d: 0, e: 1 })[r.id] ?? 2
  it('waiting, then at work, then pinned (latest pinned first), then the rest in their order', () => {
    expect(inPanelOrder(rows, rank, ['c', 'b']).map((r) => r.id)).toEqual(['d', 'e', 'c', 'b', 'a'])
  })
  it('nothing pinned, nothing going on — the order as it was', () => {
    expect(inPanelOrder(rows, () => 2, []).map((r) => r.id)).toEqual(['a', 'b', 'c', 'd', 'e'])
  })
})

describe('agent: pinning', () => {
  it('pinned — first; again — moved first; unpinned — gone', () => {
    expect(withPin(['a'], 'b', true)).toEqual(['b', 'a'])
    expect(withPin(['b', 'a'], 'a', true)).toEqual(['a', 'b'])
    expect(withPin(['b', 'a'], 'b', false)).toEqual(['a'])
  })
})

describe('the panel’s chats by project', () => {
  it('groups in the order of their first row, the keyless last; none keyed — no heads', () => {
    const rows = [{ id: 'a', p: 'web' }, { id: 'b', p: '' }, { id: 'c', p: 'api' }, { id: 'd', p: 'web' }]
    expect(chatGroups(rows, (r) => r.p, 'Без папки')).toEqual([
      { head: 'web', rows: [rows[0], rows[3]] },
      { head: 'api', rows: [rows[2]] },
      { head: 'Без папки', rows: [rows[1]] },
    ])
    expect(chatGroups([rows[1]], (r) => r.p, 'Без папки')).toEqual([{ head: '', rows: [rows[1]] }])
  })
})
