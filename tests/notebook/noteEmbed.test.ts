import { describe, expect, it } from 'vitest'
import { embedText, frontLines, noteEmbedOf } from '../../src/shared/notebook/noteEmbed'

describe('a note embedded alone on its line', () => {
  it('the note, a folder, a section; a label after | is not the name', () => {
    expect(noteEmbedOf('![[План]]')).toEqual({ note: 'План' })
    expect(noteEmbedOf('  ![[папка/План#Итоги дня]]  ')).toEqual({ note: 'папка/План', place: 'Итоги дня' })
    expect(noteEmbedOf('![[План#Раздел|подпись]]')).toEqual({ note: 'План', place: 'Раздел' })
  })
  it('pictures, recordings, links, text around — not an embed', () => {
    expect(noteEmbedOf('![[.images/a.png]]')).toBeUndefined()
    expect(noteEmbedOf('![[.audio/a.webm]]')).toBeUndefined()
    expect(noteEmbedOf('[[План]]')).toBeUndefined()
    expect(noteEmbedOf('см. ![[План]]')).toBeUndefined()
    expect(noteEmbedOf('![[#Раздел]]')).toBeUndefined()
  })
})

describe('what an embed shows', () => {
  const note = ['---', 'status: done', '---', '# Заметка', 'вступление', '', '## Шаги', 'один', '```bash', '# комментарий', '```', '### Подробно', 'два', '## Итоги', 'конец', '', 'абзац первый', 'его вторая строка', '', 'другой'].join('\n')
  it('the whole note — without its front matter', () => {
    expect(frontLines(note)).toBe(3)
    expect(frontLines('# нет')).toBe(0)
    expect(frontLines('---\nне закрыто')).toBe(0)
    expect(embedText(note)!.startsWith('# Заметка')).toBe(true)
  })
  it('a section — to the next heading as high; deeper ones and code comments inside it', () => {
    expect(embedText(note, 'Шаги')).toBe(['## Шаги', 'один', '```bash', '# комментарий', '```', '### Подробно', 'два'].join('\n'))
    expect(embedText(note, 'итоги')).toBe(['## Итоги', 'конец', '', 'абзац первый', 'его вторая строка', '', 'другой'].join('\n'))
  })
  it('a line that is not a heading — its paragraph; a place not there — none', () => {
    expect(embedText(note, 'абзац первый')).toBe('абзац первый\nего вторая строка')
    expect(embedText(note, 'нет такого')).toBeUndefined()
  })
})
