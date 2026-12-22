import type { McpTool } from '../mcp'
import type { ToolModule } from './toolModule'
import type { ToolCtx } from '../mcpTools'
import { LOCATOR, OFFSET, TAB_ARG, offsetArg, opt, str } from './toolArgs'
import { toolDoc } from '../../shared/agent/spec/toolDoc'
import { INPUT_KEY_NAMES } from '../../shared/browser/inputKeys'
import { SCROLL_TO, type ScrollTo } from '../../shared/browser/pageAgent'
import { MOUSE_BUTTONS, type MouseButton } from '../browser/agentSession'
import { KEY_TIMES_MAX, PAGE_WAIT_SEC } from '../browser/pageActions'

const isScrollTo = (v: unknown): v is ScrollTo => SCROLL_TO.some((x) => x === v)
const isButton = (v: unknown): v is MouseButton => MOUSE_BUTTONS.some((x) => x === v)
/** What an action answers (how — the rule web.act). */
const ACTED = 'что изменилось на странице'

/** The agent's hands on a page: read, click, type, wait. */
export const toolModule: ToolModule = {
  area: 'browser', about: 'страница во вкладке: чтение и действия',
  tools: pageTools,
  rules: [
    { id: 'web.login', text: 'Сайт просит войти — попроси пользователя войти во вкладке раздела «Браузер» (вход сохранится); пароли сам не вводи и не спрашивай.' },
    {
      id: 'web.source',
      text: 'Вопрос по сайту (документация, репозиторий, вики, трекер): пойми устройство ресурса (меню, оглавление, разделы, ссылки на документацию) → ищи его собственным поиском → иди по ссылкам до первоисточника; главной страницы обычно мало. Длинный документ — оглавление, потом раздел (page_read within=заголовок). В ответе — какие страницы прочитаны.',
    },
    { id: 'web.guess', text: 'Адреса и локаторы не сочиняй: адрес — из ссылок прочитанной страницы или вкладки, локатор — из page_read / page_look.' },
    {
      id: 'web.read',
      text: 'Прочитать адрес — link_read, без вкладки (файл кода или документа — по прямой ссылке на его исходный текст: «Raw», «Скачать»); вкладка (browser_go) — когда со страницей действуют, её собирают скрипты или её надо показать человеку.',
    },
    {
      id: 'web.act',
      text: 'Действие на странице (page_click / page_hover / page_type / page_press / page_scroll) ждёт, пока страница успокоится и запросы закончатся, и отвечает, что изменилось: появившиеся меню, диалоги, подсказки с пунктами и локаторами, раскрытое, новый текст, адрес, фокус. Читай ответ, а не предполагай; грузится — page_wait, а не чтение страницы раз за разом.',
    },
  ],
}

/**
 * The agent's work on a page in the built-in browser: read it as structured text (a part of it, alike blocks one by
 * one), act as a person does — a real pointer and keyboard (a press, hover, typing, keys, scroll) — each action
 * answered with what changed, waits for what loads; a picture of it, a script on it (risky: last resort).
 */
export function pageTools(c: ToolCtx): McpTool[] {
  return [
    {
      name: 'page_read',
      access: 'read',
      description: toolDoc({
        does: 'Прочитать страницу как структурированный текст — всё содержимое, а не только видимое на экране',
        when: 'что на странице; длинное — частью (within) или по блокам (each), чтобы не тратить контекст; подгружаемое при прокрутке — сначала page_scroll to=bottom',
        not: 'чем действовать (локаторы для теста) — page_look; как выглядит — page_shot',
        returns: 'заголовки (#), таблицы (| |), списки, код, поля и кнопки [роль «имя» = значение], диалоги; видя повторяющиеся блоки, подсказывает each',
        rules: ['web.source', 'web.guess', 'web.read'],
      }),
      inputSchema: {
        type: 'object',
        properties: {
          within: { type: 'string', description: "Только часть: локатор блока (page.getByRole('main'), page.locator('#diff')) или заголовка (page.getByRole('heading', { name: 'Установка' })) — его раздел до следующего заголовка того же уровня" },
          each: { type: 'string', description: 'Однотипные блоки по одному (комментарии, карточки, строки): каждый — отдельная запись с локатором' },
          offset: OFFSET,
          ...TAB_ARG,
        },
      },
      run: async (a) => (await c.page()).read({ within: opt(a.within), each: opt(a.each), offset: offsetArg(a.offset), tabId: opt(a.tabId) }),
    },
    {
      name: 'page_click',
      access: 'run',
      description: toolDoc({ does: 'Нажать на элемент настоящей мышью, как человек (наведение, нажатие, отпускание — открываются списки и меню); закрыт другим (диалог, всплывающее) — ответ скажет чем', returns: ACTED, rules: ['web.act'] }),
      inputSchema: { type: 'object', properties: { locator: LOCATOR, button: { type: 'string', enum: [...MOUSE_BUTTONS] }, double: { type: 'boolean', description: 'Двойной щелчок' }, ...TAB_ARG }, required: ['locator'] },
      run: async (a) => (await c.page()).click(str(a.locator, 'locator', 2000), { button: isButton(a.button) ? a.button : undefined, double: a.double === true, tabId: opt(a.tabId) }),
    },
    {
      name: 'page_hover',
      access: 'run',
      description: toolDoc({ does: 'Навести мышь на элемент', when: 'подсказка (tooltip), меню по наведению', returns: `${ACTED}; подсказка браузера (title) тоже`, rules: ['web.act'] }),
      inputSchema: { type: 'object', properties: { locator: LOCATOR, ...TAB_ARG }, required: ['locator'] },
      run: async (a) => (await c.page()).hover(str(a.locator, 'locator', 2000), opt(a.tabId)),
    },
    {
      name: 'page_type',
      access: 'run',
      description: toolDoc({ does: 'Ввести текст в поле с клавиатуры (прежнее значение заменяется); у списка <select> — выбрать пункт с этим текстом', returns: ACTED, rules: ['web.act'] }),
      inputSchema: { type: 'object', properties: { locator: LOCATOR, text: { type: 'string' }, submit: { type: 'boolean', description: 'Нажать Enter после' }, ...TAB_ARG }, required: ['locator', 'text'] },
      run: async (a) => (await c.page()).type(str(a.locator, 'locator', 2000), typeof a.text === 'string' ? a.text : '', a.submit === true, opt(a.tabId)),
    },
    {
      name: 'page_press',
      access: 'run',
      description: toolDoc({ does: 'Нажать клавишу или сочетание там, где фокус, или в элементе locator (фокус ставится туда, значение не трогается)', when: 'пройти список стрелкой, закрыть меню и диалоги (Escape)', returns: ACTED, rules: ['web.act'] }),
      inputSchema: {
        type: 'object',
        properties: {
          key: { type: 'string', description: `Клавиша или сочетание (Control+a, Shift+Tab): буквы, цифры, ${INPUT_KEY_NAMES.join(', ')}; модификаторы Control, Shift, Alt, Meta` },
          locator: LOCATOR,
          times: { type: 'number', description: `Сколько раз (до ${KEY_TIMES_MAX})` },
          ...TAB_ARG,
        },
        required: ['key'],
      },
      run: async (a) => (await c.page()).press(str(a.key, 'key', 100), { locator: opt(a.locator), times: typeof a.times === 'number' ? a.times : undefined, tabId: opt(a.tabId) }),
    },
    {
      name: 'page_scroll',
      access: 'run',
      description: toolDoc({ does: 'Прокрутить страницу или блок с прокруткой, где элемент locator; только locator — показать этот элемент', when: 'ленивые списки, комментарии: to=bottom, потом page_read', returns: ACTED, rules: ['web.act'] }),
      inputSchema: { type: 'object', properties: { locator: LOCATOR, to: { type: 'string', enum: [...SCROLL_TO], description: 'bottom — до конца, снова и снова, пока подгружается новое' }, ...TAB_ARG } },
      run: async (a) => (await c.page()).scroll({ locator: opt(a.locator), to: isScrollTo(a.to) ? a.to : undefined, tabId: opt(a.tabId) }),
    },
    {
      name: 'page_wait',
      access: 'read',
      description: toolDoc({ does: 'Дождаться, пока на странице появится (или исчезнет — gone) текст или элемент; без них — пока страница успокоится', when: 'данные грузятся, идёт загрузка, спиннер', returns: ACTED, rules: ['web.act'] }),
      inputSchema: {
        type: 'object',
        properties: { text: { type: 'string' }, locator: LOCATOR, gone: { type: 'boolean', description: 'Ждать, пока исчезнет' }, seconds: { type: 'number', description: `По умолчанию ${PAGE_WAIT_SEC.def}, до ${PAGE_WAIT_SEC.max}` }, ...TAB_ARG },
      },
      run: async (a) => (await c.page()).wait({ text: opt(a.text), locator: opt(a.locator), gone: a.gone === true, sec: typeof a.seconds === 'number' ? a.seconds : undefined, tabId: opt(a.tabId) }),
    },
    {
      name: 'page_shot',
      access: 'read',
      description: toolDoc({ does: 'Снимок страницы в файл PNG', when: 'как выглядит', not: 'что на странице — page_read; чем действовать — page_look', returns: 'путь файла (его можно дать пользователю)' }),
      inputSchema: { type: 'object', properties: { ...TAB_ARG } },
      run: async (a) => `Снимок: ${await (await c.page()).shot(opt(a.tabId))}`,
    },
    {
      name: 'page_eval',
      access: 'run',
      risk: 'risky',
      description: toolDoc({
        does: 'Выполнить JavaScript на странице',
        when: 'без этого никак',
        not: 'читать — page_read; действовать — page_click / page_hover / page_type / page_press; ждать — page_wait',
        returns: 'значение return',
        rules: ['web.perf'],
      }),
      inputSchema: { type: 'object', properties: { js: { type: 'string', description: 'Тело async-функции; значение — через return' }, ...TAB_ARG }, required: ['js'] },
      run: async (a) => (await c.page()).eval(str(a.js, 'js', 20_000), opt(a.tabId)),
    },
  ]
}
