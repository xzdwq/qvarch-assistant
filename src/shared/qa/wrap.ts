import { emptyFuzz, fuzzLines } from '../fuzz'
import { BEFORE_SWITCH, QA_CHECK_CALL, type QaCheckKind } from './catalog'
import { NO_ACTIONS, beforeReturn, indent, isAction, lastAction, type Wrapped } from './scenarioLines'
import { matrixWrap } from './matrixCode'
import { filesWrap } from './fileSets'

// ---------- putting a check in ----------
interface CheckWrap {
  /** Put around the actions — one such check per scenario; else added after the actions, any time. */
  around: boolean
  /** The code with the check (`all` — its lines joined). */
  wrap: (lines: string[], all: string) => Wrapped
}
/** The scenario's last action made into something; none — the person is told to record first. */
const atLastAction = (lines: string[], make: (last: number) => Wrapped): Wrapped => {
  const last = lastAction(lines)
  return last < 0 ? { error: NO_ACTIONS } : make(last)
}
/** The last action put inside a call: its opening line, the action, its closing line. */
const aroundLast = (lines: string[], last: number, open: string, close: string): Wrapped => ({
  code: [...lines.slice(0, last), open, ...indent([lines[last]]), close, ...lines.slice(last + 1)].join('\n'),
})
const WRAPS: Record<QaCheckKind, CheckWrap> = {
  reload: { around: false, wrap: (_, all) => ({ code: beforeReturn(all, 'await qa.sameAfterReload() // шаг: Перезагрузить страницу и сравнить, что осталось как было') }) },
  layout: { around: false, wrap: (_, all) => ({ code: beforeReturn(all, 'await qa.layout() // шаг: Проверить вёрстку на разных экранах и масштабах') }) },
  context: {
    around: false,
    wrap: (_, all) => ({
      code: beforeReturn(all, `await qa.snapshot('${BEFORE_SWITCH}') // шаг: Запомнить поля до смены контекста\n// ↓ запишите здесь смену контекста (компании, раздела, категории…) (кнопка «Записать» допишет сюда), затем «Проверить ▾ → Сравнить с «до смены»»`),
    }),
  },
  fuzz: {
    around: false,
    wrap: (_, all) => (/\bqa\.fuzz\(/.test(all) ? { error: 'Перебор уже есть в сценарии — его параметры в «Параметры перебора»' } : { code: beforeReturn(all, fuzzLines(emptyFuzz()).join('\n')) }),
  },
  compare: {
    around: false,
    wrap: (_, all) =>
      /\bqa\.snapshot\(/.test(all)
        ? { code: beforeReturn(all, `await qa.compareWith('${BEFORE_SWITCH}') // шаг: Сравнить поля с тем, что было до смены`) }
        : { error: 'Сначала «Сменить контекст: запомнить «до смены»», потом запись смены — и только тогда сравнение' },
  },
  // (these find their own lines: a typing, an upload — an upload by qa.dropFiles is no page action)
  matrix: { around: true, wrap: (lines) => matrixWrap(lines) },
  files: { around: true, wrap: (lines) => filesWrap(lines) },
  leave: {
    around: true,
    wrap: (lines) => atLastAction(lines, (last) => aroundLast(lines, last, 'await qa.saveAndLeave(async () => {', '}) // шаг: Сохранить и уйти со страницы — окна о несохранённых изменениях быть не должно')),
  },
  double: {
    around: true,
    wrap: (lines) =>
      atLastAction(lines, (last) => {
        const m = /^(\s*)await\s+(.+)\.click\(\)(\s*\/\/.*)?$/.exec(lines[last])
        if (!m) return { error: 'Последнее действие — не клик. Двойной клик проверяется на кнопке сохранения: запишите сценарий, который кончается нажатием на неё' }
        return { code: [...lines.slice(0, last), `${m[1]}await qa.doubleSubmit(${m[2]}) // шаг: Нажать дважды подряд — второй одинаковый запрос не должен уйти`, ...lines.slice(last + 1)].join('\n') }
      }),
  },
  load: {
    around: true,
    wrap: (lines) => atLastAction(lines, (last) => aroundLast(lines, last, 'await qa.manyRows(async () => {', '}, { upTo: 300 }) // шаг: Повторить действие до 300 раз и замерить, как держится страница')),
  },
  // the actions after the page's opening (their checks too), twice
  repeat: {
    around: true,
    wrap: (lines) =>
      atLastAction(lines, () => {
        const first = lines.findIndex(isAction)
        let end = lines.length - 1
        while (end > first && !isAction(lines[end])) end--
        return { code: [...lines.slice(0, first), 'await qa.repeat(async () => {', ...indent(lines.slice(first, end + 1)), '}) // шаг: Повторить эти действия дважды', ...lines.slice(end + 1)].join('\n') }
      }),
  },
}

/** A check put around the actions is in the code already. */
const AROUND_IN_CODE = new RegExp(
  `\\bqa\\.(${(Object.keys(WRAPS) as QaCheckKind[])
    .filter((k) => WRAPS[k].around)
    .map((k) => QA_CHECK_CALL[k])
    .join('|')})\\(`,
)

/** The code with a check put around its actions (or after them); an error — why it cannot be (said to the person). */
export function wrapCheck(code: string, kind: QaCheckKind): Wrapped {
  const lines = code.replace(/\s+$/, '').split('\n')
  const all = lines.join('\n')
  const w = WRAPS[kind]
  if (w.around && AROUND_IN_CODE.test(all)) return { error: 'В сценарии уже есть проверка, которая оборачивает действия, — уберите её или начните с чистой записи' }
  return w.wrap(lines, all)
}
