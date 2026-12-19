import type { McpTool } from '../mcp'
import type { ToolCtx } from '../mcpTools'
import { offsetArg, opt, str } from './toolArgs'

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
      description: 'Вкладки встроенного браузера: id, адрес, заголовок.',
      inputSchema: { type: 'object', properties: {} },
      run: async () => {
        const list = (await c.page()).tabs()
        return list.length ? list.map((t) => `- ${t.id}: «${t.title}» ${t.url}`).join('\n') : 'Вкладок нет'
      },
    },
    {
      name: 'browser_go',
      access: 'run',
      description: 'Открыть адрес во встроенном браузере (новая вкладка, или tabId — в этой), либо back / forward / reload. Показывает раздел «Браузер».',
      inputSchema: { type: 'object', properties: { target: { type: 'string', description: 'http(s)-адрес или back / forward / reload' }, ...tabArg }, required: ['target'] },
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
      name: 'page_eval',
      access: 'run',
      risk: 'risky',
      description: 'Выполнить JavaScript на странице (тело async-функции; значение — через return). Только когда без этого никак: сначала page_text / page_click / page_type.',
      inputSchema: { type: 'object', properties: { js: { type: 'string' }, ...tabArg }, required: ['js'] },
      run: async (a) => (await c.page()).eval(str(a.js, 'js', 20_000), opt(a.tabId)),
    },
  ]
}
