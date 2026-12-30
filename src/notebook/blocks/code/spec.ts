import { isCodeLang } from '../../domain/blockInfo'
import type { RunnableBlockSpec } from '../../domain/blockSpec'
import { heightPerLine } from '../detectors'
import { CODE_GUIDE } from './ai'

/** JS / TS run apart from the app (```js run), or the note's shared functions (```ts lib — never run alone). */
export const spec: RunnableBlockSpec<'code'> = {
  kind: 'code',
  safe: true,
  title: 'Код',
  detect: { by: 'fence', matches: ({ info }) => isCodeLang(info.lang) && (info.run || info.lib) && !(info.pw && !info.lib) },
  estimateHeight: heightPerLine(140, 20),
  runnable: true,
  chip: 'js/ts',
  serialInLoop: false,
  test: false,
  rawEditable: true,
  ai: { guide: CODE_GUIDE },
  commands: [
    {
      id: 'js',
      order: 150,
      group: 'run',
      title: 'Код JS / TS',
      hint: 'Выполняется отдельно от приложения; переменные заметки — его переменные, return — результат',
      icon: 'code',
      words: ['код', 'js', 'ts', 'javascript', 'typescript', 'скрипт', 'script', 'run', 'выполнить', 'функция'],
      run: (c) => ({ kind: 'insertBlock', markdown: `\`\`\`js run name=${c.freeName('result')}\n\n\`\`\`` }),
    },
  ],
}
