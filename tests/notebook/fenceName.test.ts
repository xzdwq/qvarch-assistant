import { describe, expect, it } from 'vitest'
import { closedBelow, fenceNameAt, fenceNameOf } from '../../src/notebook/domain/fenceName'

/** The name found on a line, and whether it is the last thing on it. */
const named = (line: string) => {
  const f = fenceNameOf(line)
  return f && [line.slice(f.from, f.to), f.last]
}

describe('a fence’s language', () => {
  it('found with any indent, marks, a space before it, flags after it', () => {
    expect(named('```sql')).toEqual(['sql', true])
    expect(named('  ~~~~ c++ ')).toEqual(['c++', true])
    expect(named('```js run id=x')).toEqual(['js', false])
    expect(named('```')).toEqual(['', true])
    expect(named('text')).toBeUndefined()
    expect(named('```inline``` code')).toBeUndefined()
  })
  it('no name: its place is right after the marks', () => {
    expect(fenceNameOf('  ```  ')).toMatchObject({ from: 5, to: 5 })
  })
  it('a cursor right after the marks, in the name, right after it — at the language; before the marks’ end, past a space after the name — not', () => {
    for (const col of [3, 4, 6]) expect(fenceNameAt('```sql  ', col)).toMatchObject({ from: 3, to: 6 })
    for (const col of [0, 2, 7, 8]) expect(fenceNameAt('```sql  ', col)).toBeUndefined()
  })
  it('closed below: by a bare fence, not by another block’s start', () => {
    expect(closedBelow(['x', '  ```'], '```')).toBe(true)
    expect(closedBelow(['x', '```js', '```'], '```')).toBe(false)
    expect(closedBelow(['x'], '```')).toBe(false)
  })
})
