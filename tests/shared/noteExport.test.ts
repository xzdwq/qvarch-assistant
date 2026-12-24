import { describe, expect, it } from 'vitest'
import { exportMarkdown, exportPage, type ExportSource } from '../../src/shared/notebook/noteExport'

const notes: Record<string, string> = {
  План: '# План\n## Шаги\nодин\n## Итоги\nконец',
  Петля: 'до\n![[Петля]]\nпосле',
}
const src: ExportSource = {
  noteText: (n) => notes[n],
  image: (rel) => (rel === '.images/a.png' ? 'data:image/png;base64,AA' : undefined),
}

describe('a note made ready to leave the app', () => {
  it('its properties as a table, its own marks gone', () => {
    const md = exportMarkdown('<!-- qa:shared doc=00000000-0000-0000-0000-000000000000 -->\n---\nstatus: в работе\nempty:\n---\n# Заметка', src)
    expect(md).toBe('| Свойство | Значение |\n| --- | --- |\n| status | в работе |\n\n# Заметка')
  })
  it('embedded notes put in; one missing — its name; embedding itself stops', () => {
    expect(exportMarkdown('![[План#Шаги]]', src)).toBe('## Шаги\nодин')
    expect(exportMarkdown('![[Нет]]', src)).toBe('> *Нет*')
    const loop = exportMarkdown('![[Петля]]', src)
    expect(loop.match(/до/g)?.length).toBe(2)
    expect(loop).toContain('> *Петля*')
  })
  it('pictures inline, recordings named, links as their words; code as it is', () => {
    expect(exportMarkdown('![[.images/a.png]]\n![[.images/b.png]]\n![[.audio/r.webm]]', src)).toBe('![](data:image/png;base64,AA)\n*(нет картинки .images/b.png)*\n*(аудиозапись r.webm)*')
    expect(exportMarkdown('см. [[План|план]] и [[План#Итоги]]', src)).toBe('см. план и План › Итоги')
    expect(exportMarkdown('```md\n[[План]]\n![[План]]\n```', src)).toBe('```md\n[[План]]\n![[План]]\n```')
  })
  it('a picture shown at a width keeps it', () => {
    expect(exportMarkdown('до\n![[.images/a.png|300]]\nпосле', src)).toBe('до\n\n<img src="data:image/png;base64,AA" alt="" width="300">\n\nпосле')
    expect(exportMarkdown('![[.images/b.png|300]]', src)).toBe('*(нет картинки .images/b.png)*')
  })
  it('the page: its title escaped', () => {
    expect(exportPage('<a & b>', '<p>x</p>')).toContain('<title>&lt;a &amp; b&gt;</title>')
  })
})
