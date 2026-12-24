import { describe, expect, it } from 'vitest'
import { inviteRevoked, rolesAbove, type SpaceRole } from '../../src/shared/transport/space'

const members = (roles: Record<string, SpaceRole>) => Object.entries(roles).map(([id, role]) => ({ id, role }))
const before = members({ a: 'owner', b: 'editor', c: 'reader' })

describe('an invitation shown on the screen after the members changed', () => {
  it('the roles above one', () => {
    expect(rolesAbove('reader')).toEqual(['owner', 'editor', 'commenter'])
    expect(rolesAbove('owner')).toEqual([])
  })
  it('a member gone — every code; a role lowered — the codes above it only', () => {
    expect(inviteRevoked('reader', before, members({ a: 'owner', b: 'editor' }))).toBe(true)
    const lowered = members({ a: 'owner', b: 'commenter', c: 'reader' })
    expect(inviteRevoked('editor', before, lowered)).toBe(true)
    expect(inviteRevoked('commenter', before, lowered)).toBe(false)
  })
  it('one joined, a role raised, nothing changed — the code stays', () => {
    for (const now of [before, [...before, { id: 'd', role: 'reader' as const }], members({ a: 'owner', b: 'editor', c: 'commenter' })]) expect(inviteRevoked('editor', before, now)).toBe(false)
  })
})
