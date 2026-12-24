import { describe, expect, it } from 'vitest'
import { imageEmbed, imageEmbedOf, imagesOf, imageWidth, IMAGE_MIN_WIDTH } from '../../src/shared/mediaEmbed'
import { linksIn } from '../../src/shared/notebook/links'
import { findBlocks } from '../../src/notebook/domain/findBlocks'

const REL = '.images/2026-10-24-ab12cd34.png'

describe('a picture’s line', () => {
  it('its file and the width it is shown at; a size gives its width', () => {
    expect(imageEmbedOf(`![[${REL}]]`)).toEqual({ rel: REL })
    expect(imageEmbedOf(`  ![[${REL}|300]]  `)).toEqual({ rel: REL, width: 300 })
    expect(imageEmbedOf(`![[${REL}|300x200]]`)).toEqual({ rel: REL, width: 300 })
    expect(imageEmbedOf(`![[${REL}|0]]`)).toEqual({ rel: REL })
  })
  it('not a picture’s line: words by it, another embed, a way out of the folder', () => {
    for (const line of [`см. ![[${REL}|300]]`, '![[Заметка|300]]', '![[.images/../x.png|300]]', `![[${REL}|широко]]`]) expect(imageEmbedOf(line)).toBeUndefined()
  })
  it('written as read; without a width — as it always was', () => {
    expect(imageEmbed(REL)).toBe(`![[${REL}]]`)
    expect(imageEmbedOf(imageEmbed(REL, 240))).toEqual({ rel: REL, width: 240 })
  })
  it('dragged: whole pixels, not a dot, not wider than the note', () => {
    expect(imageWidth(300.4, 700)).toBe(300)
    expect(imageWidth(3, 700)).toBe(IMAGE_MIN_WIDTH)
    expect(imageWidth(900, 700)).toBe(700)
    expect(imageWidth(900, 30)).toBe(30)
  })
})

describe('a picture with a width is the same picture everywhere', () => {
  it('found in a text, a link points to its file, the note has it as a component', () => {
    const text = `a\n\n![[${REL}|300]]\n\n![[${REL}]]`
    expect(imagesOf(text)).toEqual([REL])
    expect(linksIn(text).map((l) => l.target)).toEqual([REL])
    expect(findBlocks(text.split('\n')).filter((b) => b.kind === 'image')).toHaveLength(2)
  })
})
