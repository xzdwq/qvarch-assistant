import { describe, expect, it } from 'vitest'
import { agentLineMarks, firstWrittenLine, followMarks, keptOfMarks, lineHash, marksAfterAgent, marksOfKept, unchangedLines } from '../../src/shared/notebook/agentLines'
import { docLink, linkParts, parseDocLink, placeKey, placeLine, withPlaces } from '../../src/shared/notebook/links'
import { SharedText } from '../../src/shared/transport/sharedText'

describe('the lines an agent wrote in a personal note', () => {
  it('its new lines are its; lines of signs only are nobody’s; a line changed is no longer its', () => {
    const before = '# План\nсвоё\n'
    const after = '# План\nсвоё\n\n## Итог\n```work\nperiod: this-week\n```\n---\n'
    const marks = marksAfterAgent(new Map(), before, after, 'ИИ · a')
    expect([...agentLineMarks(after, marks)]).toEqual([
      [3, 'ИИ · a'],
      [4, 'ИИ · a'],
      [5, 'ИИ · a'],
    ])
    const edited = after.replace('## Итог', '## Итог недели')
    expect([...agentLineMarks(edited, followMarks(after, edited, marks)).keys()]).toEqual([4, 5])
  })
  it('a blank line between two of its lines is its too (one run); one before a person’s line is not', () => {
    const after = 'своё\n\nпервая\n\nвторая\n\nещё своё\n'
    const marks = marksAfterAgent(new Map(), 'своё\n\nещё своё\n', after, 'ИИ')
    expect([...agentLineMarks(after, marks).keys()].sort()).toEqual([2, 3, 4])
  })
  it('a line typed by a person the same as the agent’s elsewhere is the person’s', () => {
    const agentText = 'план\n```sql\nselect\n```\n'
    const marks = marksAfterAgent(new Map(), 'план\n', agentText, 'ИИ')
    expect([...agentLineMarks(agentText, marks).keys()]).toEqual([1, 2])
    // the person's own query below, its «select» the same as the agent's: the person's
    const own = `${agentText}\`\`\`sql\nselect\nfrom\n\`\`\`\n`
    expect([...agentLineMarks(own, followMarks(agentText, own, marks)).keys()]).toEqual([1, 2])
  })
  it('the marks follow their lines: lines put in above, a line moved away from its neighbours', () => {
    const text = 'своё\nот агента\nещё своё'
    const marks = marksAfterAgent(new Map(), 'своё\nещё своё', text, 'ИИ')
    const more = 'новое\nсвоё\n\nот агента\nещё своё'
    expect([...followMarks(text, more, marks)]).toEqual([[3, 'ИИ']])
  })
  it('kept by places: a mark holds only while its line has the text marked; an old record — a text met once only', () => {
    const text = 'своё\nот агента\nselect'
    const kept = keptOfMarks(text, new Map([[1, 'ИИ'], [2, 'ИИ']]))
    expect(kept).toEqual({ [`1:${lineHash('от агента')}`]: 'ИИ', [`2:${lineHash('select')}`]: 'ИИ' })
    expect([...marksOfKept(text, kept)]).toEqual([[1, 'ИИ'], [2, 'ИИ']])
    expect([...marksOfKept('своё\nот агента!\nselect', kept)]).toEqual([[2, 'ИИ']])
    const old = { [lineHash('от агента')]: 'ИИ', [lineHash('select')]: 'ИИ' }
    expect([...marksOfKept('select\nот агента\nselect', old)]).toEqual([[1, 'ИИ']])
  })
  it('the same lines matched in order; a big change matched by its ends only', () => {
    expect([...unchangedLines('a\nb\nc\nd', 'a\nx\nc\nb\nd')].sort((p, q) => p[0] - q[0])).toEqual([
      [0, 0],
      [2, 2],
      [3, 4],
    ])
  })
  it('the place a change starts: its first new line with words', () => {
    expect(firstWrittenLine('# A\nb\n', '# A\nb\n\n---\n## Итоги\nтекст\n')).toBe('## Итоги')
    expect(firstWrittenLine('a', 'a\n```\n')).toBeUndefined()
  })
})

describe('places in links', () => {
  it('a place is a heading or a line’s start, found again after the text moved', () => {
    const text = 'intro\n\n## Итоги недели\n- **AI-107**: переименование [сервиса](x)\n'
    expect(placeLine(text, 'Итоги недели')).toBe(2)
    expect(placeLine(`новая строка\n${text}`, placeKey('- **AI-107**: переименование [сервиса](x)'))).toBe(4)
    expect(placeLine(text, 'нет такого')).toBeUndefined()
  })
  it('a shared note’s link carries its place', () => {
    const l = docLink('0f5c2b8e-1111-4222-8333-944455556666', 'Док', 'abcd', 'Итоги (неделя)')
    const url = /\((qvarch:[^)]+)\)/.exec(l)![1]
    expect(parseDocLink(url)).toEqual({ doc: '0f5c2b8e-1111-4222-8333-944455556666', join: 'abcd', place: 'Итоги неделя' })
  })
  it('an answer’s links to what it wrote get the place; those that name one stay', () => {
    const doc = 'qvarch://doc/0f5c2b8e-1111-4222-8333-944455556666'
    const text = `Готово: [[Отчёт]], [[Отчёт#Своё]], [общий](${doc}) и https://example.com`
    const out = withPlaces(text, (l) => (l.kind === 'note' || l.kind === 'doc' ? '## Итоги' : undefined))
    expect(out).toBe(`Готово: [[Отчёт#Итоги]], [[Отчёт#Своё]], [общий](${doc}#%D0%98%D1%82%D0%BE%D0%B3%D0%B8) и https://example.com`)
    expect(linkParts(out).filter((p) => p.link).map((p) => p.link!.kind)).toEqual(['note', 'note', 'doc'])
  })
})

describe('a shared note’s lines written by an agent', () => {
  it('marked with the agent; a person’s edit of the line makes it theirs again', () => {
    const t = new SharedText()
    let at = 1
    t.stamp = () => ({ device: 'dev-a', at: at++ })
    t.setLocal('своё\n')
    t.setLocal('своё\nот агента\n', 'ИИ · a')
    expect(t.lineAuthors().get(1)).toEqual({ device: 'dev-a', agent: 'ИИ · a' })
    expect(t.lineAuthors().get(0)).toEqual({ device: 'dev-a' })
    t.setLocal('своё\nот агента!\n')
    expect(t.lineAuthors().get(1)).toEqual({ device: 'dev-a' })
  })
  it('a line put in after a person’s line never makes that line the agent’s', () => {
    const t = new SharedText()
    let at = 1
    t.stamp = () => ({ device: 'dev-a', at: at++ })
    t.setLocal('человек\nдальше')
    t.setLocal('человек\n\nот агента\nдальше', 'ИИ')
    expect([...t.lineAuthors()].map(([l, w]) => [l, w.agent ?? 'человек'])).toEqual([
      [0, 'человек'],
      [1, 'ИИ'],
      [2, 'ИИ'],
      [3, 'человек'],
    ])
  })
})
