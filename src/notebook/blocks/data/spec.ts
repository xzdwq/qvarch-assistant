import type { BlockSpec } from '../../domain/blockSpec'
import { fixedHeight } from '../detectors'
import { dataValueOf } from './model'
import { DATA_GUIDE } from './ai'

/** Data of the note (```json name=… / ```yaml name=…): published as soon as it parses. */
export const spec: BlockSpec<'data'> = {
  kind: 'data',
  safe: true,
  title: 'Данные',
  detect: { by: 'fence', matches: ({ info }) => (info.lang === 'json' || info.lang === 'yaml') && !!info.name && info.ref === undefined },
  estimateHeight: fixedHeight(90),
  rawEditable: true,
  ai: { guide: DATA_GUIDE },
  publishWithoutRun: { source: 'data', usesValues: false, valueOf: (body, info) => dataValueOf(info.lang, body) },
  commands: [
    {
      id: 'data',
      order: 170,
      group: 'data',
      title: 'Данные JSON',
      hint: 'Набор данных с именем — для кода и запросов',
      icon: 'braces',
      words: ['данные', 'data', 'json', 'yaml', 'массив', 'array', 'переменная', 'variable'],
      run: (c) => ({ kind: 'insertBlock', markdown: `\`\`\`json name=${c.freeName('data')}\n[]\n\`\`\`` }),
    },
  ],
}
