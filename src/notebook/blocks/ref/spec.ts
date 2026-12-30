import type { BlockSpec } from '../../domain/blockSpec'
import { fixedHeight } from '../detectors'
import { REF_GUIDE } from './ai'

/** A value of the note's context shown live (```json ref=login.body; `ref=` — not chosen yet; view=table — as a table). */
export const spec: BlockSpec<'ref'> = {
  kind: 'ref',
  title: 'Значение',
  detect: { by: 'fence', matches: ({ info }) => (info.lang === 'json' || info.lang === 'yaml') && info.ref !== undefined },
  estimateHeight: fixedHeight(90),
  rawEditable: true,
  ai: { guide: REF_GUIDE, inRun: true },
  commands: [
    {
      id: 'ref',
      order: 180,
      group: 'data',
      title: 'Значение переменной',
      hint: 'Показывает значение из контекста заметки — вживую',
      icon: 'eye',
      words: ['значение', 'value', 'ref', 'вывод', 'output', 'показать'],
      run: (c) => ({ kind: 'insertBlock', markdown: '```json ref=\n```' }),
    },
  ],
}
