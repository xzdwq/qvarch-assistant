import { describe, expect, it } from 'vitest'
import { cellCaret } from '../../src/notebook/blocks/table/modelCaret'

describe('table cell: the caret where it was clicked', () => {
  it('plain text: the same place; before it — the start, past it — the end', () => {
    expect(cellCaret('23 декабря 2026', '23 декабря 2026', 0)).toBe(0)
    expect(cellCaret('23 декабря 2026', '23 декабря 2026', 3)).toBe(3)
    expect(cellCaret('23 декабря 2026', '23 декабря 2026', 99)).toBe(15)
  })
  it('Markdown marks hidden in the cell are passed over', () => {
    // «**жирный** текст» shown as «жирный текст»: after «жир» — inside the bold
    expect(cellCaret('**жирный** текст', 'жирный текст', 3)).toBe(5)
    // the end of the shown text — the end of the text, its closing marks too
    expect(cellCaret('**жирный**', 'жирный', 6)).toBe(10)
  })
})
