import type { BlockSpec } from '../../domain/blockSpec'
import { networkGuide } from '../../../shared/browser/networkThrottle'
import { browserBlockMd } from './model'

/** The height a browser block asks for (`height:` in its body; default 560). */
const browserHeightOf = (src: string) => Number(/height:\s*(\d+)/.exec(src)?.[1]) || 560

/** Live pages in tabs right in the note (```browser, any attributes: name=…; a new one — browser1: `browser` is Playwright's own). */
export const spec: BlockSpec<'browser'> = {
  kind: 'browser',
  safe: true,
  title: 'Браузер',
  detect: { by: 'fence', matches: (h) => h.lang === 'browser' },
  estimateHeight: (src) => 128 + browserHeightOf(src),
  rawEditable: true,
  ai: { guide:`Браузер прямо в заметке: name=browser1 (имя browser занято объектом Playwright). Сценарий в нём — \`\`\`ts playwright browser=qvarch in=<его name>: отдельная страница с тем же входом. Вкладки и высота — в теле: url: …, height: 560. ${networkGuide()}` },
  commands: [
    {
      id: 'browser',
      order: 90,
      group: 'run',
      title: 'Браузер',
      hint: 'Живые страницы во вкладках прямо в заметке; запросы и время загрузки',
      icon: 'browser',
      words: ['браузер', 'browser', 'сайт', 'страница', 'web', 'вкладка', 'запросы', 'network', 'iframe', 'троттлинг', 'throttling', 'медленная сеть', 'офлайн'],
      run: (c) => ({ kind: 'insertBlock', markdown: browserBlockMd(c.freeName('browser', true)) }),
    },
  ],
}
