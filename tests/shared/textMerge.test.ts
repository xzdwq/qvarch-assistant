import { describe, expect, it } from 'vitest'
import { mergeText } from '../../src/shared/textMerge'

const text = (...lines: string[]) => lines.join('\n')
const kept = (t: string) => ({ text: t, conflict: false })

describe('two changes of one text brought together', () => {
  const base = text('# Title', '', 'one', 'two', 'three', '')

  it('one side changed: its text', () => {
    expect(mergeText(base, base, 'x')).toEqual(kept('x'))
    expect(mergeText(base, 'x', base)).toEqual(kept('x'))
  })
  it('different lines: both kept', () => {
    expect(mergeText(base, base.replace('one', 'ONE'), base.replace('three', 'THREE\nfour'))).toEqual(kept(text('# Title', '', 'ONE', 'two', 'THREE', 'four', '')))
    // (next to each other too)
    expect(mergeText(base, base.replace('one', 'ONE'), base.replace('two', 'TWO'))).toEqual(kept(text('# Title', '', 'ONE', 'TWO', 'three', '')))
    expect(mergeText(base, base.replace('one\n', ''), base.replace('three', 'three\nfour'))).toEqual(kept(text('# Title', '', 'two', 'three', 'four', '')))
  })
  it('different words of a line: both kept', () => {
    const line = 'a long line of a note'
    expect(mergeText(line, 'a long line of a note, typed', 'a short line of a note')).toEqual(kept('a short line of a note, typed'))
  })
  it('the same change on both sides is kept once', () => {
    const both = base.replace('two', 'TWO\nmore')
    expect(mergeText(base, both, both)).toEqual(kept(both))
    expect(mergeText(base, both.replace('# Title', '# Mine'), both)).toEqual(kept(both.replace('# Title', '# Mine')))
    // what both added at the end — once, though one side added more
    expect(mergeText('a', 'a\nb\nc', 'a\nb')).toEqual(kept('a\nb\nc'))
  })
  it('both added at the end: both kept', () => {
    expect(mergeText('a', 'a\nmine', 'a\ntheirs')).toEqual(kept('a\nmine\ntheirs'))
    const m = mergeText('a\n', 'a\nmine', 'a\ntheirs')
    expect(m).toEqual(kept('a\nmine\ntheirs'))
  })
  it('the same words changed: ours stays, said to be a conflict; the rest is still brought together', () => {
    const m = mergeText(base, base.replace('two', 'mine'), base.replace('two', 'theirs').replace('# Title', '# New'))
    expect(m).toEqual({ text: text('# New', '', 'one', 'mine', 'three', ''), conflict: true })
    // a line deleted here and changed there
    expect(mergeText(base, base.replace('two\n', ''), base.replace('two', 'theirs'))).toEqual({ text: base.replace('two\n', ''), conflict: true })
    // halves of one word never make a third one
    expect(mergeText('cat', 'cut', 'cap')).toEqual({ text: 'cut', conflict: true })
  })
  it('random changes of different lines: nothing lost, nothing doubled', () => {
    let seed = 7
    const rnd = (n: number) => (seed = (seed * 1103515245 + 12345) % 2147483648) % n
    for (let run = 0; run < 300; run++) {
      const lines = Array.from({ length: 12 }, (_, i) => `line ${rnd(4)} of ${i}`)
      const mine = [...lines]
      const other = [...lines]
      const want = [...lines]
      for (let i = 0; i < lines.length; i++) {
        const side = rnd(4)
        if (side > 1) continue
        const now = [`new ${run}.${i}`, `${lines[i]}\nadded ${run}.${i}`][rnd(2)]
        ;(side ? mine : other)[i] = now
        want[i] = now
      }
      expect(mergeText(lines.join('\n'), mine.join('\n'), other.join('\n'))).toEqual(kept(want.join('\n')))
    }
  })
  it('a note rewritten whole is brought together at once', () => {
    const big = (w: string) => Array.from({ length: 20_000 }, (_, i) => `${w} ${i}`).join('\n')
    const t0 = performance.now()
    expect(mergeText(big('a'), big('b'), big('c')).conflict).toBe(true)
    expect(performance.now() - t0).toBeLessThan(5000)
  })
})
