import type { McpTool } from '../mcp'
import type { ToolCtx } from '../mcpTools'
import { offsetArg, opt, str } from './toolArgs'
import { checkReport } from '../../shared/browser/checkReport'
import { apiEndpointText, apiEndpointsText, apiHostsText } from '../../shared/apiMap/agentText'
import { PERF_DEVICES, PERF_NETWORKS, PERF_SETTLE_MS, perfDevice, perfNetwork, perfNetworkTitle } from '../../shared/browser/perf/perfModel'
import { perfReportText } from '../../shared/browser/perf/perfReport'
import { AGENT_NAV } from '../../shared/browser/constants'

const CHECK_ACTIONS = ['findings', 'on', 'off', 'clear'] as const
type CheckAction = (typeof CHECK_ACTIONS)[number]

const LOCATOR = 'локатор из page_look (page.getByRole(…), page.getByText(…), page.locator(css)…) или просто текст на странице'
const tabArg = { tabId: { type: 'string', description: 'вкладка (browser_tabs); не задана — последняя, которую смотрел пользователь' } }

/**
 * The agent's hands in the built-in browser: the tabs, a tab taken somewhere, its text, a click, typing, a picture of
 * it, a script on it (risky: it may do anything the page can). The browser not open yet — the window opens it first.
 */
export function browserTools(c: ToolCtx): McpTool[] {
  return [
    {
      name: 'browser_tabs',
      access: 'read',
      description: 'Вкладки встроенного браузера: id, адрес, заголовок. Профиль браузера постоянный: в нём входы пользователя (cookie, localStorage) — страницы открываются под его авторизацией.',
      inputSchema: { type: 'object', properties: {} },
      run: async () => {
        const list = (await c.page()).tabs()
        return list.length ? list.map((t) => `- ${t.id}: «${t.title}» ${t.url}`).join('\n') : 'Вкладок нет'
      },
    },
    {
      name: 'browser_go',
      access: 'run',
      description: 'Открыть адрес во встроенном браузере (новая вкладка, или tabId — в этой), либо back / forward / reload / hardReload. hardReload — перезагрузка без кэша (как Ctrl+Shift+R): страница и все её файлы заново; так инспектор (page_inspect) видит загрузку с нуля. Показывает раздел «Браузер».',
      inputSchema: { type: 'object', properties: { target: { type: 'string', description: `http(s)-адрес или ${Object.keys(AGENT_NAV).join(' / ')}` }, ...tabArg }, required: ['target'] },
      run: async (a) => {
        const t = await (await c.page()).go(str(a.target, 'target', 4000), opt(a.tabId))
        await c.ui('navigate', { section: 'browser', target: { tabId: t.id } }).catch(() => undefined)
        return `Вкладка ${t.id}: «${t.title}» ${t.url}`
      },
    },
    {
      name: 'page_text',
      access: 'read',
      description: 'Видимый текст страницы во вкладке (длинный — частями: offset).',
      inputSchema: { type: 'object', properties: { offset: { type: 'number' }, ...tabArg } },
      run: async (a) => (await c.page()).text(opt(a.tabId), offsetArg(a.offset)),
    },
    {
      name: 'page_click',
      access: 'run',
      description: `Нажать на элемент страницы. locator — ${LOCATOR}.`,
      inputSchema: { type: 'object', properties: { locator: { type: 'string' }, ...tabArg }, required: ['locator'] },
      run: async (a) => (await c.page()).click(str(a.locator, 'locator', 2000), opt(a.tabId)),
    },
    {
      name: 'page_type',
      access: 'run',
      description: `Ввести текст в поле (прежнее значение заменяется), submit — нажать Enter после. locator — ${LOCATOR}.`,
      inputSchema: { type: 'object', properties: { locator: { type: 'string' }, text: { type: 'string' }, submit: { type: 'boolean' }, ...tabArg }, required: ['locator', 'text'] },
      run: async (a) => (await c.page()).type(str(a.locator, 'locator', 2000), typeof a.text === 'string' ? a.text : '', a.submit === true, opt(a.tabId)),
    },
    {
      name: 'page_shot',
      access: 'read',
      description: 'Снимок страницы в файл PNG (путь — в ответе, его можно дать пользователю). Что на странице для действий — page_look.',
      inputSchema: { type: 'object', properties: { ...tabArg } },
      run: async (a) => `Снимок: ${await (await c.page()).shot(opt(a.tabId))}`,
    },
    {
      name: 'api_map',
      access: 'read',
      description: 'Карта API встроенного браузера (копится, пока открыты страницы): без host — сайты; host — его адреса (метод, путь, вызовы, ответы, время); key («METHOD host/path» из списка) — адрес целиком: параметры, поля тела и ответа. Пользователь видит панель «Карта API».',
      inputSchema: { type: 'object', properties: { host: { type: 'string' }, key: { type: 'string' } } },
      run: async (a) => {
        const map = await c.apiMap()
        void c.ui('browserPanel', { mode: 'map' }).catch(() => undefined)
        const key = opt(a.key)
        const host = opt(a.host) ?? (key ? key.split(' ')[1]?.split('/')[0] : undefined)
        if (!host) return apiHostsText(map.hosts())
        const list = map.list(host)
        if (!key) return apiEndpointsText(host, list)
        const e = list.find((x) => x.key === key) ?? list.find((x) => `${x.method} ${x.host}${x.path}` === key || `${x.method} ${x.path}` === key)
        if (!e) throw new Error(`Нет адреса «${key}» — список: api_map host=${host}`)
        return apiEndpointText(e)
      },
    },
    {
      name: 'browser_check',
      access: 'run',
      description:
        'Панель «Проверка» встроенного браузера: следит за вкладками и собирает ошибки — 5xx / 4xx, обрывы и CORS, пустые id, двойные отправки, сообщения об ошибке, бесконечная загрузка, консоль, медленные запросы, вёрстка. action: findings — находки (по умолчанию), on / off — наблюдение, clear — очистить. Пользователь видит панель в браузере.',
      inputSchema: { type: 'object', properties: { action: { type: 'string', enum: [...CHECK_ACTIONS] }, offset: { type: 'number' } } },
      run: async (a) => {
        const action: CheckAction = CHECK_ACTIONS.find((x) => x === a.action) ?? 'findings'
        const check = await c.browserCheck()
        const DO: Record<CheckAction, () => void> = {
          findings: () => undefined,
          on: () => void check.set({ on: true }),
          off: () => void check.set({ on: false }),
          clear: () => check.clear(),
        }
        DO[action]()
        // (the person sees the same findings: the panel opened in the browser — the section left as it is)
        await c.ui('browserPanel', { mode: 'check' }).catch(() => undefined)
        return checkReport(check.state(), check.list(), offsetArg(a.offset))
      },
    },
    {
      name: 'page_perf',
      access: 'run',
      description: `Замер загрузки страницы отдельно от экрана (вкладки пользователя не трогаются): как первый визит (кэш выключен), на устройстве и сети на выбор — сколько и чего загружено (каждый файл: размер, время, частями ли), Web Vitals (TTFB, FCP, LCP и его элемент, CLS, долгие задачи), видео (poster, preload, кадр и блок, сколько загружено), идущие анимации (свойства, бесконечные, цена: раскладка / перерисовка / композитор), картинки без размеров и без lazy. Для вопросов о скорости, весе и оптимизации страницы — вместо своего JavaScript. Сравнение: замерь до и после, телефон и компьютер, разные сети. url — адрес (пусто — вкладка tabId или последняя просмотренная); device: ${PERF_DEVICES.map((d) => `${d.id} (${d.title})`).join(', ')}; network: ${PERF_NETWORKS.map((n) => `${n} (${perfNetworkTitle(n)})`).join(', ')}; settleMs — сколько наблюдать после загрузки (по умолчанию ${PERF_SETTLE_MS.def}, до ${PERF_SETTLE_MS.max}); scroll=true — за это время прокрутить страницу до конца: отложенные до прокрутки картинки и блоки загрузятся и войдут в замер (полный вес страницы, а не только первого экрана).`,
      inputSchema: {
        type: 'object',
        properties: {
          url: { type: 'string' },
          device: { type: 'string', enum: PERF_DEVICES.map((d) => d.id) },
          network: { type: 'string', enum: [...PERF_NETWORKS] },
          settleMs: { type: 'number' },
          scroll: { type: 'boolean' },
          ...tabArg,
        },
      },
      run: async (a) => {
        const url = opt(a.url) || (await c.page()).urlOf(opt(a.tabId))
        if (!/^https?:\/\//i.test(url)) throw new Error(`Замерить можно только http(s)-адрес, а не «${url}»`)
        const device = perfDevice(a.device).id
        const run = await c.probePerf({ url, device, network: perfNetwork(a.network), ...(typeof a.settleMs === 'number' ? { settleMs: a.settleMs } : {}), ...(a.scroll === true ? { scroll: true } : {}) })
        return perfReportText(run)
      },
    },
    {
      name: 'page_eval',
      access: 'run',
      risk: 'risky',
      description: 'Выполнить JavaScript на странице (тело async-функции; значение — через return). Только когда без этого никак: сначала page_text / page_click / page_type; скорость и вес страницы — page_perf.',
      inputSchema: { type: 'object', properties: { js: { type: 'string' }, ...tabArg }, required: ['js'] },
      run: async (a) => (await c.page()).eval(str(a.js, 'js', 20_000), opt(a.tabId)),
    },
  ]
}
