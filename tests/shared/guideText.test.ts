import { describe, expect, it } from 'vitest'
import { findGuideSections, guideChapters, type GuideSection } from '../../src/shared/guideText'

const OF = { id: 'x', group: 'Раздел', icon: 'book' }

describe('the guide', () => {
  it('cuts a Markdown guide by its second-level headings, the text before the first one kept', () => {
    const md = 'вступление\n\n## Первая `{{a}}`\n\nтекст\n\n### внутри\n\nещё\n\n## Вторая\nконец\n'
    expect(guideChapters(md, OF)).toEqual([
      { ...OF, id: 'x-1', title: 'Первая {{a}}', md: 'вступление\n\n\nтекст\n\n### внутри\n\nещё' },
      { ...OF, id: 'x-2', title: 'Вторая', md: 'конец' },
    ])
  })
  it('a heading inside a code fence is code', () => {
    const [only, ...rest] = guideChapters('## Пример\n```\n## не глава\n```\nпосле', OF)
    expect(rest).toEqual([])
    expect(only).toMatchObject({ md: '```\n## не глава\n```\nпосле' })
  })
  it('searches the titles and the texts, not the markup of HTML', () => {
    const all: GuideSection[] = [
      { id: 'a', group: 'g', title: 'Вкладки', icon: 'x', html: '<p class="secret">a &lt; b</p>' },
      { id: 'b', group: 'g', title: 'Прочее', icon: 'x', md: 'про вкладки' },
    ]
    const ids = (q: string) => findGuideSections(all, q).map((s) => s.id)
    expect(ids('  ')).toEqual(['a', 'b'])
    expect(ids('ВКЛАДКИ')).toEqual(['a', 'b'])
    expect(ids('a < b')).toEqual(['a'])
    expect(ids('secret')).toEqual([])
  })
})
