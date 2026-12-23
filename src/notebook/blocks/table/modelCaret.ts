/**
 * Where the caret goes in a cell's text when the cell is clicked: the cell shows its text drawn (Markdown — its
 * marks hidden), the click is at a place of the shown text; the text's place of it — the shown letters matched in
 * the text in turn (a mark's letters are passed over).
 */
export function cellCaret(text: string, shown: string, offset: number): number {
  if (offset <= 0) return 0
  // (past the shown text — the text's very end, after its closing marks)
  if (offset >= shown.length) return text.length
  let si = 0
  for (let ri = 0; ri < text.length; ri++) {
    if (si >= offset) return ri
    if (text[ri] === shown[si]) si++
  }
  return text.length
}
