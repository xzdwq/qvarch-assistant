import { describe, expect, it } from 'vitest'
import { buildPack } from '../../src/shared/agent/contextPack'
import { isUntitledName, UNTITLED_NOTE } from '../../src/shared/vault'

const pack = (title: string, access: 'lazy' | 'none' = 'lazy') =>
  buildPack({ agentName: 'ИИ', owner: 'владелец', instructions: '', links: [], folder: [], messages: [{ name: 'Вы', text: 'привет' }], question: 0, budget: 50_000, access, doc: { title, path: `Папка/${title}.md`, text: '' } })

describe('a document no one has named', () => {
  it('its name is the one a new note gets (or the next free one); a name given — not', () => {
    expect([UNTITLED_NOTE, `${UNTITLED_NOTE} 2`, ` ${UNTITLED_NOTE} 12 `].every(isUntitledName)).toBe(true)
    expect([`${UNTITLED_NOTE} план`, 'План релиза', `${UNTITLED_NOTE}2`].some(isUntitledName)).toBe(false)
  })
  it('the AI may name it (when it sees what it is about) — told only for such a document and with tools', () => {
    expect(pack(UNTITLED_NOTE).system).toContain('<r id="doc.name">')
    expect(pack(`${UNTITLED_NOTE} 3`).system).toContain('note_move')
    expect(pack('План релиза').system).not.toContain('<r id="doc.name">')
    expect(pack(UNTITLED_NOTE, 'none').system).not.toContain('<r id="doc.name">')
  })
})
