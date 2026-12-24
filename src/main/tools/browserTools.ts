import type { McpTool } from '../mcp'
import type { ToolModule } from './toolModule'
import type { ToolCtx } from '../mcpTools'
import { OFFSET, TAB_ARG, offsetArg, opt, str } from './toolArgs'
import { toolDoc } from '../../shared/agent/spec/toolDoc'
import { checkReport } from '../../shared/browser/checkReport'
import { apiEndpointText, apiEndpointsText, apiHostsText } from '../../shared/apiMap/agentText'
import { PERF_DEVICES, PERF_NETWORKS, PERF_SETTLE_MS, perfDevice, perfNetwork, perfNetworkTitle } from '../../shared/browser/perf/perfModel'
import { perfReportText } from '../../shared/browser/perf/perfReport'
import { AGENT_NAV } from '../../shared/browser/constants'

const CHECK_ACTIONS = ['findings', 'on', 'off', 'clear'] as const
type CheckAction = (typeof CHECK_ACTIONS)[number]


/** The built-in browser: tabs, the API map, the «Проверка» panel, page speed. */
export const toolModule: ToolModule = {
  area: 'browser', about: 'вкладки браузера, проверка страниц, карта API, скорость',
  tools: browserTools,
  rules: [
    { id: 'web.check', text: 'Ошибки сети, консоли и страницы — browser_check (панель «Проверка»); устройство сайта и запросы — page_inspect (инспектор).' },
    { id: 'web.perf', text: 'Скорость, вес, оптимизация страницы — page_perf (первый визит, телефон / компьютер, медленная сеть); выводы — по его цифрам, не по своему page_eval.' },
  ],
}

/**
 * The agent's built-in browser: the tabs, a tab taken somewhere, the API map, the checks, a page's load measured (the
 * page itself read and acted on — `pageTools`). The browser not open yet — the window opens it first.
 */
export function browserTools(c: ToolCtx): McpTool[] {
  return [
    {
      name: 'browser_tabs',
      access: 'read',
      description: toolDoc({ does: 'Вкладки встроенного браузера', returns: 'id, адрес, заголовок каждой', rules: ['web.profile'] }),
      inputSchema: { type: 'object', properties: {} },
      run: async () => {
        const list = (await c.page()).tabs()
        return list.length ? list.map((t) => `- ${t.id}: «${t.title}» ${t.url}`).join('\n') : 'Вкладок нет'
      },
    },
    {
      name: 'browser_go',
      access: 'run',
      description: toolDoc({ does: 'Перейти во вкладке встроенного браузера: адрес (без tabId — новая вкладка), назад, вперёд, перезагрузка; показывает раздел «Браузер»', not: 'только прочитать адрес — link_read (без вкладки)', returns: 'вкладка: id, свежий заголовок, адрес', rules: ['web.profile', 'web.read', 'web.guess'] }),
      inputSchema: {
        type: 'object',
        properties: { target: { type: 'string', description: `http(s)-адрес или ${Object.keys(AGENT_NAV).join(' / ')}; hardReload — без кэша (как Ctrl+Shift+R): так page_inspect видит загрузку с нуля` }, ...TAB_ARG },
        required: ['target'],
      },
      run: async (a) => {
        const t = await (await c.page()).go(str(a.target, 'target', 4000), opt(a.tabId))
        await c.ui('navigate', { section: 'browser', target: { tabId: t.id } }).catch(() => undefined)
        // (not opened — said: else the title of nothing reads as a page that is there)
        return t.error ? `Вкладка ${t.id}: страница не открылась — ${t.error.desc} (${t.error.code}), адрес ${t.error.url}` : `Вкладка ${t.id}: «${t.title}» ${t.url}`
      },
    },
    {
      name: 'api_map',
      access: 'read',
      description: toolDoc({ does: 'Карта API встроенного браузера — копится, пока открыты страницы (пользователь видит панель «Карта API»)', when: 'какие запросы шлёт сайт, их параметры и ответы', returns: 'без host — сайты; host — его адреса (метод, путь, вызовы, ответы, время); key — адрес целиком: параметры, поля тела и ответа' }),
      inputSchema: { type: 'object', properties: { host: { type: 'string' }, key: { type: 'string', description: '«METHOD host/path» из списка' } } },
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
      description: toolDoc({
        does: 'Панель «Проверка» встроенного браузера: следит за вкладками и собирает ошибки (пользователь видит панель)',
        returns: 'находки: 5xx / 4xx, обрывы и CORS, пустые id, двойные отправки, сообщения об ошибке, бесконечная загрузка, консоль, медленные запросы, вёрстка',
        rules: ['web.check'],
      }),
      inputSchema: { type: 'object', properties: { action: { type: 'string', enum: [...CHECK_ACTIONS], description: 'findings — находки (по умолчанию), on / off — наблюдение, clear — очистить' }, offset: OFFSET } },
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
      description: toolDoc({
        does: 'Замерить загрузку страницы отдельно от экрана (вкладки пользователя не трогаются) — как первый визит, кэш выключен, на устройстве и сети на выбор',
        when: 'скорость, вес, оптимизация; сравнение — до и после, телефон и компьютер, разные сети',
        returns:
          'что загружено (каждый файл: размер, время, частями ли), Web Vitals (TTFB, FCP, LCP и его элемент, CLS, долгие задачи), видео (poster, preload, кадр и блок, сколько загружено), идущие анимации (свойства, бесконечные, цена: раскладка / перерисовка / композитор), картинки без размеров и без lazy',
        rules: ['web.perf'],
      }),
      inputSchema: {
        type: 'object',
        properties: {
          url: { type: 'string', description: 'Пусто — вкладка tabId или последняя просмотренная' },
          device: { type: 'string', enum: PERF_DEVICES.map((d) => d.id), description: PERF_DEVICES.map((d) => `${d.id} — ${d.title}`).join(', ') },
          network: { type: 'string', enum: [...PERF_NETWORKS], description: PERF_NETWORKS.map((n) => `${n} — ${perfNetworkTitle(n)}`).join(', ') },
          settleMs: { type: 'number', description: `Сколько наблюдать после загрузки (по умолчанию ${PERF_SETTLE_MS.def}, до ${PERF_SETTLE_MS.max})` },
          scroll: { type: 'boolean', description: 'За это время прокрутить до конца: отложенные картинки и блоки войдут в замер (полный вес страницы, а не первого экрана)' },
          ...TAB_ARG,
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
  ]
}
