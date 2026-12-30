import type { BlockSpec } from '../../domain/blockSpec'
import { fenceOfLang, heightPerLine, singleLine } from '../detectors'

/** An empty ```toc fence: the note's headings drawn as its table of contents. */
const TOC_MD = '```toc\n```'

/** The note's table of contents (its headings; a click goes to the section). */
export const spec: BlockSpec<'toc'> = {
  kind: 'toc',
  safe: true,
  ai: { sample: true },
  title: 'Оглавление',
  detect: fenceOfLang('toc'),
  // (a line [toc] alone, as Typora and other editors write it — a document brought from them shows its contents too)
  alsoDetect: singleLine(42, /^\s*\[toc\]\s*$/i),
  estimateHeight: heightPerLine(60, 26),
  rawEditable: true,
  commands: [
    {
      id: 'toc',
      order: 290,
      group: 'text',
      title: 'Оглавление',
      hint: 'Список заголовков заметки — клик ведёт к разделу',
      icon: 'list',
      words: ['оглавление', 'содержание', 'toc', 'contents'],
      run: () => ({ kind: 'insertBlock', markdown: TOC_MD }),
    },
  ],
}
