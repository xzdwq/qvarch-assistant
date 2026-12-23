import type { QaMark } from '../browser/constants'
/**
 * «Проверить ▾» of a Playwright block: the recorded actions wrapped into a ready check (the `qa` object of the
 * runner does it). The result of each check — passed / failed / a warning, a sentence, a table «до / после»,
 * pictures (the layout's sizes).
 */
/**
 * A picture a run leaves in its folder that the window may read: the last page (final / failure), a layout check's
 * screen (layout-<w>x<h>-<zoom>.png), the scenario's own (shot-<n>.png). Nothing else of the folder is handed out.
 */
export const isRunPicture = (name: string): boolean => /^(final|failure)\.png$|^layout-\d+x\d+-\d+\.png$|^shot-\d+\.png$/.test(name)

/** The result entries that are no checks: the scenario's own pictures (shot()), how the page answered input (uiMetrics). */
export const RESULT_ENTRY_KINDS = ['shots', 'ui'] as const
export type ResultEntryKind = (typeof RESULT_ENTRY_KINDS)[number]
export const SCENARIO_SHOTS: ResultEntryKind = 'shots'
export const UI_METRICS: ResultEntryKind = 'ui'

export interface QaCheck {
  kind: QaCheckKind | ResultEntryKind
  name: string
  state: QaMark
  /** One sentence: what was done, what came. */
  summary: string
  /** A table: its head and rows (what / before / after…). */
  head?: string[]
  rows?: string[][]
  /** Each row's own verdict (a row to look at is marked). */
  marks?: QaMark[]
  /** The rows go in groups by their first cell (shown once per group). */
  group?: boolean
  /** Pictures the check left in the run's folder (layout-<w>x<h>-<zoom>.png; the scenario's own — shot-<n>.png), with what each is. */
  shots?: Array<{ file: string; label: string; bad: number }>
}

/** The snapshot's name the context check remembers. */
export const BEFORE_SWITCH = 'до смены'

/** A check of «Проверить ▾»: its name and hint, the call it puts into the code, what it needs. */
export interface QaCheckDef {
  id: string
  label: string
  hint: string
  /** The call it puts into the code (`await qa.<call>(…)`). */
  call: string
  /** Other calls that are this check too (the layout over the whole scenario). */
  alsoCalls?: readonly string[]
  /** The time (s) its block needs at least: a smaller limit set is raised to it. */
  timeoutSec?: number
  /** It fits only such code (none — any scenario). */
  fits?: (code: string) => boolean
  /** What an AI must know to use it beyond its hint (said only when the AI asks of this check: pw_check_about). */
  ai?: string
}

/** The checks of «Проверить ▾», in the menu's order — each once, with all it is. */
const QA_CHECK_LIST = [
  {
    id: 'leave',
    label: 'Сохранить и уйти',
    hint: 'Последнее действие — сохранение. После ответа сервера страница уходит назад: окна «несохранённые изменения» быть не должно',
    call: 'saveAndLeave',
  },
  {
    id: 'reload',
    label: 'Сравнить с перезагрузкой',
    hint: 'После действий запоминаются поля формы и строки таблиц, страница перезагружается — всё должно остаться как было',
    call: 'sameAfterReload',
  },
  {
    id: 'double',
    label: 'Двойной клик по сохранению',
    hint: 'Последний клик делается дважды подряд: на сервер не должны уйти два одинаковых запроса (дубли)',
    call: 'doubleSubmit',
  },
  {
    id: 'repeat',
    label: 'Повторить действия дважды',
    hint: 'Действия после открытия страницы выполняются два раза подряд: видно, что отправлялось и как менялось число строк',
    call: 'repeat',
  },
  {
    id: 'layout',
    label: 'Вёрстка на разных экранах',
    hint: 'Страница в конце сценария на ширинах 375 / 768 / 1280 / 1920 и масштабах 80 / 100 / 125 %: прокрутка вбок, вылезающий и обрезанный текст, перекрытия, элементы за краем — со снимками',
    call: 'layout',
    ai: 'Вёрстка, респонсив, мобильная версия, разные экраны и масштабы — только эта проверка, не свой цикл с page.setViewportSize и page.screenshot: снимки каждого экрана с обведёнными проблемами и таблица проблем попадают в результат только от неё. Экраны — правкой строки: await qa.layout({ widths: [360, 390, 768, 1366, 1920], zooms: [100], height: 900 }). Весь сценарий заново на каждом экране (меню прячется на узком) — await qa.layoutEach({ widths: […], zooms: [100] }, async () => { …действия… }). Найденные проблемы роняют блок: у критерия «найти дефекты» ставь expect=complete.',
    alsoCalls: ['layoutEach'],
    // a dozen screens: a few minutes
    timeoutSec: 300,
  },
  {
    id: 'load',
    label: 'Нагрузка: повторить до 300 раз',
    hint: 'Последнее действие (например «Добавить строку») повторяется до 300 раз: строки в DOM, узлы, задержка ввода, долгие задачи — нужен ли виртуальный скролл',
    call: 'manyRows',
    ai: 'Меняет данные на сервере (сотни строк) — перед запуском скажи об этом пользователю.',
    // hundreds of actions — the block may take its time (15 min at most, unless more is set)
    timeoutSec: 900,
  },
  {
    id: 'files',
    label: 'Прогнать с разными файлами',
    hint: 'Сценарий с загрузкой файла — по разу на каждый файл набора из «Тестовых файлов» (набор того файла, что выбран при записи). Видно: принят файл или отклонён, что ответил сервер и сказала страница, совпало ли с ожиданием файла',
    call: 'eachFile',
    // a file per run — an import each: time for every one
    timeoutSec: 1200,
    // only for a scenario that uploads a file
    fits: (code) => /\bqa\.(file|eachFile)\(/.test(code),
  },
  {
    id: 'matrix',
    label: 'Матрица значений полей',
    hint: 'Каждое заполняемое в сценарии поле по очереди: пусто, пробелы, слишком длинное, неверные число / дата / e-mail… — остальные как записаны. Видно: сохранилось ли, что сказали форма и сервер, что ушло в запросе. Принятые варианты меняют данные на сервере — в конце записанные значения возвращаются. Значения можно составить самому («Значения матрицы»)',
    call: 'fieldMatrix',
    ai: 'Работает только со значениями: после pw_check задай их инструментом pw_check_values (значения, вводимые в поле; каждое — отдельный прогон сценария) — не пиши свои списки вариантов в коде. Меняет данные на сервере — перед запуском скажи об этом пользователю. Найденные проблемы роняют блок: у критерия «найти дефекты» ставь expect=complete.',
    // the scenario a few dozen times
    timeoutSec: 1200,
  },
  {
    id: 'fuzz',
    label: 'Перебор параметров запроса',
    hint: 'Запрос, который отправил сценарий (поиск, фильтр, выгрузка), отправляется ещё раз с перебором выбранных параметров: массивы из 0 / 1 / 20 / 21 / 100 элементов, пусто, null, длинные строки, числа… Видно: статус, время, сколько найдено; где ломается («с 21 элемента») и где больше значений дали меньше найденных. Вход — как у сценария',
    call: 'fuzz',
    ai: 'Работает только со значениями: после pw_check задай параметры запроса и их значения инструментом pw_check_values — не пиши свои списки вариантов в коде.',
  },
  {
    id: 'context',
    label: 'Сменить контекст: запомнить «до смены»',
    hint: 'Контекст — то, от чего зависит форма: выбранная компания, раздел, категория, проект, язык, вкладка. Шаг 1: запоминаются все поля сейчас. Шаг 2: «Записать» — переключите контекст. Шаг 3: «Сравнить с «до смены»»',
    call: 'snapshot',
    ai: 'Смена контекста одним сценарием: действия → pw_check kind=context (запомнить поля) → допиши в сценарий переключение контекста (note_edit) → pw_check kind=compare.',
  },
  {
    id: 'compare',
    label: 'Сравнить с «до смены»',
    hint: 'Шаг 3: поля после смены контекста сравниваются с запомненными. Значение, которое осталось прежним, показывается — проверьте, должно ли оно было остаться или «протекло» из прошлого контекста',
    call: 'compareWith',
    ai: 'Ставится после kind=context и переключения контекста в сценарии (note_edit).',
    // only for something remembered «до смены» first
    fits: (code) => /\bqa\.snapshot\(/.test(code),
  },
] as const satisfies readonly QaCheckDef[]
export type QaCheckKind = (typeof QA_CHECK_LIST)[number]['id']
export const QA_CHECKS: ReadonlyArray<QaCheckDef & { id: QaCheckKind }> = QA_CHECK_LIST
const checkOf = (kind: QaCheckKind) => QA_CHECKS.find((c) => c.id === kind)!
/** The time (s) a long check needs its block to have at least (none — the block's own limit). */
export const qaCheckTimeout = (kind: QaCheckKind): number | undefined => checkOf(kind).timeoutSec
/** The checks that fit the code now. */
export const checksFor = (code: string) => QA_CHECKS.filter((c) => !c.fits || c.fits(code))
/** The call a check puts into the code. */
export const qaCheckCall = (kind: QaCheckKind): string => checkOf(kind).call
/** Every call a check puts into the code → its check. */
const KIND_OF_CALL = new Map<string, QaCheckKind>(QA_CHECKS.flatMap((c) => [c.call, ...(c.alsoCalls ?? [])].map((call): [string, QaCheckKind] => [call, c.id])))
/** The calls of a check in the code. */
export const callsOf = (kind: QaCheckKind) => [...KIND_OF_CALL].filter(([, k]) => k === kind).map(([call]) => call)

/** The checks in the code, in the order they run (each line — one). */
export function checksIn(code: string): QaCheckKind[] {
  const out: QaCheckKind[] = []
  for (const l of code.split('\n')) {
    const m = /^\s*await\s+qa\.(\w+)\(/.exec(l)
    const k = m && KIND_OF_CALL.get(m[1])
    if (k) out.push(k)
  }
  return out
}
