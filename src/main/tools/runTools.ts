import type { McpTool } from '../mcp'
import type { ToolModule } from './toolModule'
import type { ToolCtx } from '../mcpTools'
import { NOTE_PATH, noteArg, opt, str } from './toolArgs'
import { toolDoc } from '../../shared/agent/spec/toolDoc'
import { blockSpec, RUNNABLE_KINDS } from '../../notebook/blocks/specs'
import { qvarchGuide } from './runGuide'
import { QA_CHECKS } from '../../shared/qaChecks'
import { checkBlockIn } from '../../notebook/blocks/pw/model'
import { checkValuesIn, type CheckValues, type MatrixValue } from '../../notebook/blocks/pw/modelCheckValues'
import type { FuzzParam } from '../../shared/fuzz/spec'
import { MATRIX_MODES, type MatrixMode } from '../../shared/qaMatrixQuery'
import { TOUCH } from '../../shared/agent/touches'

/** What runs by its name (from the block registry): the runnable kinds and a loop. */
const RUN_BY_NAME = [...RUNNABLE_KINDS.map((k) => blockSpec(k).title), blockSpec('loop').title].join(', ')
/** A Playwright block of a note, by its name. */
const PW_BLOCK = { type: 'string', description: 'Имя блока Playwright (name=…)' } as const

/** Said over results that have not changed since this turn asked last (no run since). */
export const RESULTS_UNCHANGED = 'Без изменений с прошлого вызова note_results: новых запусков не было, отчёт тот же. Не опрашивай по кругу — запусти note_run сам или спроси пользователя.'

/** Running notes: the guide, a run, its results, Playwright checks, the page a scenario works on. */
export const toolModule: ToolModule = {
  area: 'notebook', about: 'запуск блоков заметки, проверки Playwright, разбор страницы',
  tools: runTools,
  rules: [
    { id: 'nb.linked', text: 'Заметки по ссылкам — контекст: читай и выполняй (note_run меняет только результаты), не правь без нужды; нужны их значения — блок ```values с from: [[Заметка]].' },
    {
      id: 'nb.autotests',
      text: 'Автотесты Playwright: как писать — qvarch_guide, готовая проверка — pw_check_about kind=… (одна, выбранная), навешивать — pw_check, значения матрицы и перебора — pw_check_values; основа теста — записанный пользователем сценарий.',
    },
    { id: 'web.locators', text: 'Локаторы бери со страницы (page_look / page_read), не выдумывай.', alsoIn: ['browser'] },
    {
      id: 'web.profile',
      text: 'Встроенный браузер — постоянный профиль пользователя: его входы (SSO, cookie, localStorage) сохраняются; вкладки, page_perf и сценарии Playwright с browser=qvarch (in=<браузер заметки> — в фоне) работают под его авторизацией. Внешний браузер получает вход только с флагом session.',
      alsoIn: ['browser'],
    },
  ],
}

/** Running: the guide to runnable notes, a run, its results, the browser. */
export function runTools(c: ToolCtx): McpTool[] {
  // the results each note gave this tool set (one agent's turn): the same again — said so, polling stopped
  const seenResults = new Map<string, string>()
  return [
    {
      name: 'qvarch_guide',
      touches: () => [{ kind: 'guide', op: 'read', ref: '', label: 'справка Qvarch' }],
      access: 'read',
      description: toolDoc({ does: 'Справка по исполняемым блокам заметок: как писать каждый, переменные {{ }}, флаги, циклы, отчёты, готовые проверки Playwright, работа с серверами', when: 'перед созданием или правкой исполняемых блоков', rules: ['nb.autotests'] }),
      inputSchema: { type: 'object', properties: {} },
      run: async () => qvarchGuide(),
    },
    {
      name: 'note_run',
      touches: (a) => [{ kind: 'component', op: 'run', ref: TOUCH.s(a.block) ? `${TOUCH.notePath(TOUCH.s(a.path))}#${TOUCH.s(a.block)}` : TOUCH.notePath(TOUCH.s(a.path)), label: TOUCH.s(a.block) || `${TOUCH.noteName(TOUCH.s(a.path))}: всё` }],
      access: 'run',
      description: toolDoc({
        does: `Выполнить заметку: все блоки сверху вниз (как «Выполнить всё») или один блок по имени — ${RUN_BY_NAME}; скрипт оболочки, изменённый тобой, пользователь сначала подтверждает`,
        returns: 'отчёт после конца: статусы, шаги тестов, ошибки, результаты',
        rules: ['nb.linked'],
      }),
      inputSchema: { type: 'object', properties: { path: NOTE_PATH, block: { type: 'string', description: 'Имя блока или цикла (name=…); пусто — вся заметка' } }, required: ['path'] },
      run: async (a) => {
        const path = noteArg(c.tree, a.path)
        return c.ui<string>('run', { path, block: opt(a.block) })
      },
    },
    {
      name: 'note_results',
      touches: (a) => TOUCH.note('read', TOUCH.s(a.path)),
      access: 'read',
      description: toolDoc({
        does: 'Последние результаты заметки без запуска; идёт прогон — сначала дожидается его конца (до 5 мин)',
        not: 'опроса по кругу; результата своего note_run — он в его ответе',
        returns: 'отчёт по блокам и значения переменных',
      }),
      inputSchema: { type: 'object', properties: { path: NOTE_PATH }, required: ['path'] },
      run: async (a) => {
        const path = noteArg(c.tree, a.path)
        const report = await c.ui<string>('report', { path })
        const same = seenResults.get(path) === report
        seenResults.set(path, report)
        return same ? `${RESULTS_UNCHANGED}\n\n${report}` : report
      },
    },
    {
      name: 'pw_check_about',
      access: 'read',
      description: toolDoc({
        does: 'Одна готовая проверка Playwright: что она делает, какой вызов ставит в сценарий, сколько идёт и что учесть, ставя её',
        returns: 'описание этой проверки',
        rules: ['nb.autotests'],
      }),
      inputSchema: { type: 'object', properties: { kind: { type: 'string', enum: QA_CHECKS.map((k) => k.id) } }, required: ['kind'] },
      run: async (a) => {
        const k = QA_CHECKS.find((x) => x.id === a.kind)
        if (!k) throw new Error(`Нет проверки ${String(a.kind)}: есть ${QA_CHECKS.map((x) => x.id).join(', ')}`)
        const calls = [k.call, ...(k.alsoCalls ?? [])].map((c) => `qa.${c}(…)`).join(' / ')
        return [`## ${k.label} (${k.id})`, k.hint, k.ai ?? '', `В сценарии: await ${calls}${k.timeoutSec ? ` · блоку нужно не меньше ${k.timeoutSec} с` : ''}`].filter(Boolean).join('\n')
      },
    },
    {
      name: 'pw_check',
      touches: (a) => [{ kind: 'component', op: 'write', ref: `${TOUCH.notePath(TOUCH.s(a.path))}#${TOUCH.s(a.block)}`, label: `${TOUCH.s(a.block)} · ${TOUCH.s(a.kind)}` }],
      access: 'write',
      description: toolDoc({
        does: 'Навесить на сценарий Playwright готовую проверку — как пункт «Проверить ▾» у блока (что она делает и что учесть — pw_check_about)',
        returns: 'добавлена или почему не подходит; потом — note_run',
        rules: ['nb.autotests'],
      }),
      inputSchema: {
        type: 'object',
        properties: { path: NOTE_PATH, block: PW_BLOCK, kind: { type: 'string', enum: QA_CHECKS.map((k) => k.id) } },
        required: ['path', 'block', 'kind'],
      },
      run: async (a) => {
        const path = noteArg(c.tree, a.path)
        const check = QA_CHECKS.find((k) => k.id === a.kind)
        if (!check) throw new Error(`Нет проверки ${String(a.kind)}: есть ${QA_CHECKS.map((k) => k.id).join(', ')}`)
        const r = checkBlockIn(await c.ui<string>('read', { path }), str(a.block, 'block', 120), check.id)
        if ('error' in r) throw new Error(r.error)
        await c.ui('write', { path, text: r.text })
        return `Проверка «${check.label}» добавлена в «${String(a.block)}» (${path}). Запуск — note_run.`
      },
    },
    {
      name: 'pw_check_values',
      touches: (a) => [{ kind: 'component', op: 'write', ref: `${TOUCH.notePath(TOUCH.s(a.path))}#${TOUCH.s(a.block)}`, label: `${TOUCH.s(a.block)} · значения ${TOUCH.s(a.kind)}` }],
      access: 'write',
      description: toolDoc({
        does: 'Значения готовой проверки сценария Playwright — как «Значения матрицы» и «Параметры перебора» у блока: без них проверка ничего не перебирает',
        when: 'после pw_check kind=matrix или kind=fuzz',
        rules: ['nb.autotests'],
      }),
      inputSchema: {
        type: 'object',
        properties: {
          path: NOTE_PATH,
          block: PW_BLOCK,
          kind: { type: 'string', enum: ['matrix', 'fuzz'] },
          fields: {
            type: 'object',
            description:
              'kind=matrix: { "<f1 или имя поля из qa.fieldMatrix>": [{ label, value — строка как есть, или expr — выражение gen.text(255) / gen.email() / gen.int(1, 9) …, bad: true — форма должна отклонить }] }. Каждое значение — отдельный прогон сценария с ним в поле (остальные поля — как записаны)',
          },
          mode: { type: 'string', enum: [...MATRIX_MODES], description: 'kind=matrix: query — поле поиска / фильтра (судить по запросу со значением: статус, сколько найдено); save — форма с сохранением; не дан — определится сам' },
          request: { type: 'string', description: 'kind=fuzz: «GET /api/путь» — метод и путь без сайта и параметров; запрос, отправленный сценарием, повторяется с каждым значением' },
          params: {
            type: 'array',
            description: 'kind=fuzz: [{ path: "query.<имя>" или "body.<путь>", cases: [{ label, value — выражение: \'""\', \'null\', \'drop\' (без параметра), \'size(21)\' (массив из 21), \'gen.text(1000)\', \'"-1"\' }] }]',
            items: { type: 'object' },
          },
          found: { type: 'string', description: 'kind=fuzz: где в ответе «сколько найдено» (meta.total…); можно не давать' },
        },
        required: ['path', 'block', 'kind'],
      },
      run: async (a) => {
        const path = noteArg(c.tree, a.path)
        const values: CheckValues =
          a.kind === 'fuzz'
            ? { kind: 'fuzz', request: String(a.request ?? ''), params: Array.isArray(a.params) ? (a.params as FuzzParam[]) : [], ...(typeof a.found === 'string' ? { found: a.found } : {}) }
            : { kind: 'matrix', fields: a.fields && typeof a.fields === 'object' ? (a.fields as Record<string, MatrixValue[]>) : {}, ...(MATRIX_MODES.includes(a.mode as MatrixMode) ? { mode: a.mode as MatrixMode } : {}) }
        const r = checkValuesIn(await c.ui<string>('read', { path }), str(a.block, 'block', 120), values)
        if ('error' in r) throw new Error(r.error)
        await c.ui('write', { path, text: r.text })
        return `Значения проверки записаны в «${String(a.block)}» (${path}). Запуск — note_run.`
      },
    },
    {
      name: 'page_look',
      touches: (a) => [{ kind: 'web', op: 'read', ref: TOUCH.s(a.url), label: TOUCH.cut(TOUCH.s(a.url).replace(/^https?:\/\//, ''), 40) || 'страница' }],
      access: 'run',
      areas: ['browser', 'notebook'],
      description: toolDoc({
        does: 'Что на странице встроенного браузера можно нажать и заполнить — не DOM, до 120 элементов; элементы после действий (окна, шаги формы) — только когда это состояние открыто',
        when: 'пишешь или правишь тест и не знаешь локаторов',
        not: 'локаторы уже есть в записанном сценарии; текст страницы — page_read',
        returns: 'элементы с готовыми локаторами, как пишет запись сценария',
        rules: ['web.locators', 'web.profile'],
      }),
      inputSchema: { type: 'object', properties: { url: { type: 'string', description: 'Адрес (из компонента «Браузер» или из теста); пусто — страница, открытая у пользователя' } } },
      run: async (a) => {
        const url = opt(a.url)
        if (url && !/^https?:\/\//i.test(url)) throw new Error('Только http(s) адреса')
        return c.lookAtPage(url)
      },
    },
    {
      name: 'page_inspect',
      access: 'run',
      areas: ['browser', 'notebook'],
      description: toolDoc({
        does: 'Разбор страницы встроенным инспектором (пользователь видит его в панели браузера); был выключен — включится, журнал действий тогда пуст: попроси пользователя повторить действие',
        when: 'как устроен сайт, почему тормозит, что сломалось после действия',
        returns:
          'технологии с версиями, отрисовка (SSR / SSG / CSR, SPA, PWA), Web Vitals, проблемы (сеть, кэш, безопасность, cookie, DOM), журнал действий пользователя (что нажали, сколько заняло, запросы — медленные и с ошибками), ошибки консоли, занятость потока',
        rules: ['web.check'],
      }),
      inputSchema: { type: 'object', properties: { url: { type: 'string', description: 'Адрес открытой вкладки; пусто — открытая у пользователя' } } },
      run: async (a) => {
        const url = opt(a.url)
        if (url && !/^https?:\/\//i.test(url)) throw new Error('Только http(s) адреса')
        const report = await c.inspectPage(url)
        // (the person sees the same report: the inspector's panel opened in the browser — the section left as it is)
        await c.ui('browserPanel', { mode: 'inspect' }).catch(() => undefined)
        return report
      },
    },
    {
      name: 'browser_open',
      touches: (a) => [{ kind: 'web', op: 'read', ref: TOUCH.s(a.url), label: TOUCH.cut(TOUCH.s(a.url).replace(/^https?:\/\//, ''), 40) }],
      access: 'run',
      areas: ['browser', 'notebook'],
      description: toolDoc({ does: 'Открыть адрес во встроенном браузере', not: 'навигация во вкладке (назад, перезагрузка) — browser_go; только прочитать адрес — link_read (без вкладки)', rules: ['web.profile'] }),
      inputSchema: { type: 'object', properties: { url: { type: 'string' } }, required: ['url'] },
      run: async (a) => {
        const url = str(a.url, 'url', 4000)
        if (!/^https?:\/\//i.test(url)) throw new Error('Только http(s) адреса')
        c.openInBrowser(url)
        return `Открыто: ${url}`
      },
    },
  ]
}
