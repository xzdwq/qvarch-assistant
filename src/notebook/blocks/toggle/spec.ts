import type { BlockSpec } from '../../domain/blockSpec'
import { heightPerLine, wordsOf } from '../detectors'
import { parseToggle, TOGGLE_CLOSE, TOGGLE_OPEN, toggleMd } from './model'

/** A fold: `<details>` … `</details>` (an unclosed one is plain text). */
export const spec: BlockSpec<'toggle'> = {
  kind: 'toggle',
  safe: true,
  title: 'Свёртка',
  detect: {
    by: 'lines',
    order: 70,
    match(lines, i) {
      if (!TOGGLE_OPEN.test(lines[i])) return undefined
      let j = i + 1
      while (j < lines.length && !TOGGLE_CLOSE.test(lines[j])) j++
      return j < lines.length ? j : undefined
    },
  },
  estimateHeight: heightPerLine(40, 24),
  shownText: (src) => wordsOf(parseToggle(src)),
  rawEditable: true,
  // (is a fold itself)
  fold: 'none',
  ai: { guide:'Сворачиваемый раздел: подробности, которые не нужны с первого взгляда (логи, длинные списки).' },
  commands: [
    {
      id: 'toggle',
      order: 280,
      group: 'text',
      title: 'Свёртка',
      hint: 'Заголовок, который раскрывает скрытый текст',
      icon: 'chevronRight',
      words: ['свёртка', 'свертка', 'toggle', 'details', 'раскрывающийся', 'спойлер', 'spoiler', 'collapse'],
      run: () => ({ kind: 'insertBlock', markdown: toggleMd({ title: '', body: '', open: true }) }),
    },
  ],
}
