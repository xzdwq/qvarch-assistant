import { Text } from '@codemirror/state'
import { describe, expect, it } from 'vitest'
import { findBlocks } from '../../src/notebook/domain/findBlocks'
import { findLoops, loopDepths } from '../../src/notebook/domain/loop'
import { docText, noteParseOf } from '../../src/notebook/domain/noteParse'

const note = (n: number) => ['# Note', '<!-- qa:loop name=l -->', '```js loop', 'for (const i of [1]) await body({ i })', '```', '```http name=a', `GET https://site/${n}`, '```', '<!-- /qa:loop -->', '| a | b |', '| - | - |', '| 1 | 2 |'].join('\n')

describe("a note's parse shared by its text", () => {
  it('gives what the parsers give', () => {
    const lines = note(1).split('\n')
    const p = noteParseOf(note(1))
    expect(p.lines).toEqual(lines)
    expect(p.blocks).toEqual(findBlocks(lines))
    expect(p.blocks.length).toBeGreaterThan(2)
    expect(p.loops).toEqual(findLoops(lines))
    expect(p.depth).toEqual(loopDepths(findLoops(lines), lines.length))
  })
  it('one parse per version, another text — another one', () => {
    const p = noteParseOf(note(2))
    expect(noteParseOf(note(2)).blocks).toBe(p.blocks)
    // (the version before the key is still there after the next one)
    expect(noteParseOf(note(3)).blocks).not.toEqual(p.blocks)
    expect(noteParseOf(note(2))).toBe(p)
    for (let n = 10; n < 20; n++) noteParseOf(note(n))
    expect(noteParseOf(note(2))).not.toBe(p)
  })
  it("a document's text is made once", () => {
    const doc = Text.of(['a', 'b'])
    let made = 0
    const counted = { toString: () => (made++, doc.toString()) }
    expect([docText(counted), docText(counted)]).toEqual(['a\nb', 'a\nb'])
    expect(made).toBe(1)
  })
})
