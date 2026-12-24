import { describe, expect, it } from 'vitest'
import { EditorSelection, EditorState } from '@codemirror/state'
import { linkEdit, setHeading, toggleCodeBlock, toggleLines, toggleMark, wikiLinkEdit, type FormatEdit } from '../../src/notebook/editor/toolbar/formatEdits'

/** A text with the selection marked by `⟦` … `⟧` (or a cursor `|`), the edit applied: the text and the selection back. */
function apply(marked: string, edit: FormatEdit): string {
  const cursor = marked.indexOf('|')
  const from = cursor >= 0 ? cursor : marked.indexOf('⟦')
  const to = cursor >= 0 ? cursor : marked.indexOf('⟧') - 1
  const doc = cursor >= 0 ? marked.replace('|', '') : marked.replace('⟦', '').replace('⟧', '')
  const s = EditorState.create({ doc, selection: EditorSelection.range(from, to) })
  const spec = edit(s)
  const n = spec ? s.update(spec).state : s
  const r = n.selection.main
  const t = n.doc.toString()
  return r.empty ? `${t.slice(0, r.head)}|${t.slice(r.head)}` : `${t.slice(0, r.from)}⟦${t.slice(r.from, r.to)}⟧${t.slice(r.to)}`
}

describe('inline marks', () => {
  it('put on and taken away again (the selection kept on the text)', () => {
    expect(apply('a ⟦word⟧ b', toggleMark('bold'))).toBe('a **⟦word⟧** b')
    expect(apply('a **⟦word⟧** b', toggleMark('bold'))).toBe('a ⟦word⟧ b')
    expect(apply('a ⟦**word**⟧ b', toggleMark('bold'))).toBe('a ⟦word⟧ b')
    expect(apply('x ⟦y⟧ z', toggleMark('strike'))).toBe('x ~~⟦y⟧~~ z')
    expect(apply('x ⟦y⟧ z', toggleMark('code'))).toBe('x `⟦y⟧` z')
  })
  it('a cursor: an empty pair to type in; pressed again — gone', () => {
    expect(apply('a |b', toggleMark('bold'))).toBe('a **|**b')
    expect(apply('a **|**b', toggleMark('bold'))).toBe('a |b')
  })
  it('italic inside bold: added, not mistaken for bold’s own stars', () => {
    expect(apply('**⟦w⟧**', toggleMark('italic'))).toBe('***⟦w⟧***')
    expect(apply('***⟦w⟧***', toggleMark('italic'))).toBe('**⟦w⟧**')
    expect(apply('***⟦w⟧***', toggleMark('bold'))).toBe('*⟦w⟧*')
    expect(apply('*⟦w⟧*', toggleMark('bold'))).toBe('***⟦w⟧***')
  })
})

describe('lines', () => {
  it('a list made, another list’s sign replaced, the same again — plain text (the indent kept)', () => {
    expect(apply('⟦one\n\ntwo⟧', toggleLines('bullet'))).toBe('⟦- one\n\n- two⟧')
    expect(apply('⟦- one\n  - two⟧', toggleLines('ordered'))).toBe('⟦1. one\n  2. two⟧')
    expect(apply('⟦1. one\n2. two⟧', toggleLines('task'))).toBe('⟦- [ ] one\n- [ ] two⟧')
    expect(apply('⟦- [ ] one\n- [x] two⟧', toggleLines('task'))).toBe('⟦one\ntwo⟧')
    expect(apply('⟦- one\n- [ ] two⟧', toggleLines('bullet'))).toBe('⟦- one\n- two⟧')
  })
  it('a cursor on an empty line: the sign put there, the cursor after it', () => {
    expect(apply('a\n|\nb', toggleLines('task'))).toBe('a\n- [ ] |\nb')
    expect(apply('text|', toggleLines('quote'))).toBe('> text|')
    expect(apply('> text|', toggleLines('quote'))).toBe('text|')
  })
  it('headings: a level set (the old one replaced), the same level again — plain text', () => {
    expect(apply('Title|', setHeading(2))).toBe('## Title|')
    expect(apply('### Title|', setHeading(1))).toBe('# Title|')
    expect(apply('## Title|', setHeading(2))).toBe('Title|')
    expect(apply('## Title|', setHeading(0))).toBe('Title|')
  })
})

describe('marks over several lines', () => {
  it('a mark on each line’s text (after its sign), empty lines left alone; again — taken away', () => {
    expect(apply('⟦one\n\ntwo⟧', toggleMark('bold'))).toBe('⟦**one**\n\n**two**⟧')
    expect(apply('⟦**one**\n\n**two**⟧', toggleMark('bold'))).toBe('⟦one\n\ntwo⟧')
    expect(apply('⟦- a\n- [ ] b⟧', toggleMark('italic'))).toBe('⟦- *a*\n- [ ] *b*⟧')
    expect(apply('## ti⟦tle\ntext⟧ more', toggleMark('strike'))).toBe('## ti⟦~~tle~~\n~~text~~⟧ more')
  })
  it('some lines marked already — the mark put on the rest', () => {
    expect(apply('⟦**a**\nb⟧', toggleMark('bold'))).toBe('⟦**a**\n**b**⟧')
  })
})

describe('a selection ending at the next line’s start (Shift+↓)', () => {
  it('that line is not taken along', () => {
    expect(apply('⟦one\n⟧two', toggleLines('bullet'))).toBe('⟦- one\n⟧two')
    expect(apply('⟦one\n⟧two', setHeading(1))).toBe('⟦# one\n⟧two')
  })
})

describe('code block', () => {
  it('a part of a line, selected either way: on lines of its own, the text around it kept', () => {
    expect(apply('run ⟦npm i⟧ now\nnext', toggleCodeBlock)).toBe('run\n```|\nnpm i\n```\nnow\nnext')
    const back = EditorState.create({ doc: 'run npm i now', selection: EditorSelection.range(9, 4) })
    expect(back.update(toggleCodeBlock(back)!).state.doc.toString()).toBe('run\n```\nnpm i\n```\nnow')
  })
  it('whole lines: fenced in place, the rest of the note untouched', () => {
    expect(apply('a\n⟦cmd \\\n  --x > out.gz⟧\nb', toggleCodeBlock)).toBe('a\n```|\ncmd \\\n  --x > out.gz\n```\nb')
    expect(apply('⟦one\ntwo\n⟧three', toggleCodeBlock)).toBe('```|\none\ntwo\n```\nthree')
  })
  it('from the middle of a line to the middle of another: both cut there', () => {
    expect(apply('see ⟦x\ny⟧ end', toggleCodeBlock)).toBe('see\n```|\nx\ny\n```\nend')
  })
  it('a list item’s indent kept on the fences', () => {
    expect(apply('- item\n  ⟦code⟧', toggleCodeBlock)).toBe('- item\n  ```|\n  code\n  ```')
  })
  it('a block inside the selection: never fenced again — its fences taken away', () => {
    expect(apply('⟦```js\nx\n```⟧\n', toggleCodeBlock)).toBe('⟦x⟧\n')
    expect(apply('a\n⟦````js\nx\n````⟧', toggleCodeBlock)).toBe('a\n⟦x⟧')
    expect(apply('⟦t\n```\nx\n```⟧', toggleCodeBlock)).toBe('⟦t\nx⟧')
  })
  it('in a code block already (a cursor, a selection in it or over its fences) — back to text', () => {
    expect(apply('a\n```\n⟦x\ny⟧\n```\nb', toggleCodeBlock)).toBe('a\n⟦x\ny⟧\nb')
    expect(apply('⟦```sh\nx\n```⟧', toggleCodeBlock)).toBe('⟦x⟧')
    expect(apply('```\nx|\n```', toggleCodeBlock)).toBe('x|')
    expect(apply('a\n```|\n```\nb', toggleCodeBlock)).toBe('a\n|b')
    expect(apply('a\n```|\nx\n```\nb', toggleCodeBlock)).toBe('a\n|x\nb')
    expect(apply('a\n```\nopen|', toggleCodeBlock)).toBe('a\nopen|')
  })
  it('a cursor outside any block, or only line breaks selected: nothing to do', () => {
    expect(toggleCodeBlock(EditorState.create({ doc: 'text' }))).toBeUndefined()
    expect(toggleCodeBlock(EditorState.create({ doc: 'a\n\nb', selection: EditorSelection.range(1, 3) }))).toBeUndefined()
  })
})

describe('links', () => {
  it('text — its address to write (selected); an address — its text to write', () => {
    expect(apply('see ⟦docs⟧ here', linkEdit)).toBe('see [docs](⟦https://⟧) here')
    expect(apply('⟦https://a.b/c⟧', linkEdit)).toBe('[|](https://a.b/c)')
    expect(apply('a |', wikiLinkEdit)).toBe('a [[|]]')
    expect(apply('⟦Note⟧', wikiLinkEdit)).toBe('[[Note|]]')
  })
})
