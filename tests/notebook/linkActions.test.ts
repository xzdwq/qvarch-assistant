import { describe, expect, it } from 'vitest'
import { blockUnderLine, linkAddress, linkEditPos, openHint, opensInPage } from '../../src/shared/notebook/linkActions'
import { browserBlockMd } from '../../src/notebook/blocks/browser/model'

describe('a link’s menu', () => {
  it('copies the address; an e-mail without mailto:', () => {
    expect(linkAddress('https://example.test/a?b=1')).toBe('https://example.test/a?b=1')
    expect(linkAddress('mailto:someone@example.test')).toBe('someone@example.test')
  })
  it('opens only pages here', () => {
    expect(opensInPage('https://example.test')).toBe(true)
    expect(opensInPage('HTTP://example.test')).toBe(true)
    expect(opensInPage('mailto:someone@example.test')).toBe(false)
  })
  it('edit: a chip — at its start; a card — past its line’s indent', () => {
    expect(linkEditPos(15, { from: 10, text: 'see https://a.test' })).toBe(15)
    expect(linkEditPos(10, { from: 10, text: '   https://a.test' })).toBe(13)
    expect(linkEditPos(10, { from: 10, text: 'https://a.test' })).toBe(10)
  })
  it('its hint says what a click does: in the reading mode a plain one opens', () => {
    expect(openHint('https://a.test', false)).toBe('https://a.test\nCtrl+щелчок — открыть · щелчок — править')
    expect(openHint('https://a.test', true)).toBe('https://a.test\nщелчок — открыть')
  })
  it('open here: a browser block under the link’s line, a blank line between', () => {
    const md = browserBlockMd('browser2', 'https://a.test/p?q=1')
    expect(md).toBe('```browser name=browser2\nurl: https://a.test/p?q=1\nheight: 560\n```')
    const doc = 'https://a.test/p?q=1\nnext'
    const { at, insert } = blockUnderLine({ to: 20 }, false, md)
    expect(doc.slice(0, at) + insert + doc.slice(at)).toBe(`https://a.test/p?q=1\n\n${md}\nnext`)
  })
  it('the note’s last line: a line after the block to write on', () => {
    expect(blockUnderLine({ to: 5 }, true, 'X').insert).toBe('\n\nX\n')
  })
})
