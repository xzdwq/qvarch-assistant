import { describe, expect, it } from 'vitest'
import { draftDirty, newDraft, rebaseDraft } from '../../src/shared/extensions/draft'
import { newExtension } from '../../src/shared/extensions/model'

const saved = () => ({ ...newExtension('x', 'a.test'), css: 'a{}' })

describe('an extension being edited', () => {
  it('changed elsewhere: what is typed stays, the rest follows', () => {
    const d = newDraft(saved())
    d.draft.js = 'typed'
    const next = { ...saved(), css: 'b{}', js: 'theirs', on: false }
    rebaseDraft(d, next)
    expect(d.draft).toMatchObject({ css: 'b{}', js: 'typed', on: false })
    expect(draftDirty(d, next)).toBe(true)
  })
  it('not touched: never unsaved, whatever changes elsewhere; the bar places are not the draft', () => {
    const d = newDraft(saved())
    const next = { ...saved(), css: 'b{}' }
    rebaseDraft(d, next)
    expect(draftDirty(d, next)).toBe(false)
    expect(draftDirty(d, { ...next, folded: true, places: { b: 'tab' } })).toBe(false)
    expect(draftDirty(undefined, next)).toBe(false)
  })
  it('saved: taken as main made it; typed while it was being saved — kept', () => {
    const d = newDraft(saved())
    d.draft.name = ' N '
    d.draft.js = '1'
    const sent = newDraft(d.draft).draft
    d.draft.js = '12'
    const answer = { ...sent, name: 'N' }
    // main's news comes before its answer
    rebaseDraft(d, answer)
    rebaseDraft(d, answer, sent)
    expect(d.draft).toMatchObject({ name: 'N', js: '12' })
    expect(draftDirty(d, answer)).toBe(true)
  })
})
