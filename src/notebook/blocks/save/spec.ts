import type { RunnableBlockSpec } from '../../domain/blockSpec'
import { fixedHeight } from '../detectors'
import { saveMd } from './model'
import { SAVE_GUIDE } from './ai'

/** «Сохранить в файл» (```save): a variable kept as a file each run, when it changed. */
export const spec: RunnableBlockSpec<'save'> = {
  kind: 'save',
  title: 'Сохранить в файл',
  detect: { by: 'fence', matches: ({ info }) => info.lang === 'save' },
  estimateHeight: fixedHeight(110),
  runnable: true,
  chip: 'file',
  serialInLoop: false,
  test: false,
  rawEditable: true,
  ai: { guide: SAVE_GUIDE },
  commands: [
    {
      id: 'save',
      order: 130,
      group: 'run',
      title: 'Сохранить в файл',
      hint: 'Каждый прогон — новый файл с переменной (Excel / CSV / JSON / текст), только если данные изменились',
      icon: 'download',
      words: ['файл', 'сохранить', 'save', 'export', 'экспорт', 'выгрузка', 'excel', 'xlsx', 'csv', 'json', 'txt'],
      run: (c) => ({ kind: 'insertBlock', markdown: saveMd('') }),
    },
  ],
}
