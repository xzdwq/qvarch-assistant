# Агент в любом разделе — план реализации

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Чат с агентом открывается из любого раздела по логотипу; агент знает раздел, переходит между разделами, действует инструментами разделов (браузер и расширения, «Моя работа», блокнот), ищет по базе знаний ссылками, опасное делает после подтверждения.

**Architecture:** Расширяем текущий стек чатов (подход A): панель — из существующих частей (лента, `BlockChat`), «свои чаты» — локальные и отмеченные комнаты. Ход — тот же `AgentRunner`; добавляются снимок контекста приложения (операция окна `where`), навигация (`navigate`), метаданные инструментов (разделы, риск), подтверждение в слое инструментов (операция окна `approve`), новые инструменты, индекс FTS5, обрезка, сообщения во время хода, сжатие истории.

**Tech Stack:** Electron 44, Vue 3, TypeScript, Tailwind v4 (`tw:`), `node:sqlite` (FTS5 есть — проверено), vitest.

**Spec:** `docs/superpowers/specs/2026-12-19-agent-panel-design.md`

## Global Constraints

- Отвечать и писать интерфейс по-русски; комментарии в коде — короткие, на английском, в стиле существующих.
- **Не коммитить, не трогать git-состояние, ничего не писать в Jira.** Шаг «commit» в задачах заменён проверкой `git status` (только чтение).
- Не запускать и не закрывать приложение. Проверка интерфейса — только в скрытом изолированном профиле, без кражи фокуса.
- Код не править через heredoc / sed / `node -e` — только Edit/Write.
- Никаких названий проектов, стендов, веток, задач в коде, тестах, интерфейсе.
- Нет цепочек `if / else if` по типу — реестр, таблица обработчиков или `switch` с исчерпывающей проверкой.
- Наборы значений — `as const` массив в модуле констант своего контекста, тип выводится.
- Файл до ~400 строк; чистая логика — в `src/shared` (тесты собираются через `tsconfig.node.json`, `src/renderer` они не видят).
- Всплывающие меню — `usePopover` / `<Popover>`; Esc закрывает только верхний слой (`shared/popoverLayers.ts`).
- Заголовки в одну строку; при нехватке места прячется второстепенное. Кнопки одного ряда — одной высоты. Цвета — только CSS-переменные.
- Новый метод IPC — тип в `QaApi` (`src/shared/api.ts`) + строка в `QA_ROUTES` (`src/shared/ipc/routes.ts`); каналы руками не писать.
- Время пользователя ИИ не двигает и не удаляет; создаёт только в свободное время.
- Тесты: `fnm env --use-on-cd | Out-String | Invoke-Expression; fnm use 22.20.0; npx vitest run <путь>` (PowerShell). Сборка — одна, в задаче 22.

## Review Focus

1. **Ход вызван другим человеком** (общая заметка, свой чат с людьми) — нет `app`, нет `app_open`/навигации, нет `risky`-инструментов, открытая у владельца заметка не становится `doc`. Тест — задача 6 и 8.
2. **Плашка поверх занятого времени / через полночь / нулевой длины** — обрезается до свободных кусков ≥ 5 мин или отказ с объяснением; существующие плашки не меняются. Тест — задача 13.
3. **Встроенный браузер ещё не открыт** — браузерный инструмент переводит окно в раздел «Браузер», дожидается вкладки и работает, а не падает с «ещё не открыт». Тест — задача 10 (на чистой функции ожидания).
4. **Подтверждение висит, а ход остановили / приложение закрыли** — карточка гаснет «прервано», инструмент возвращает ошибку, ход помечается прерванным при следующем запуске. Тест — задачи 8 и 19.
5. **Поиск по базе с кириллицей, словоформами и спецсимволами FTS** (`"`, `*`, `-`, `:`) — запрос не падает синтаксической ошибкой FTS, находит «расширение» по «расширения». Тест — задача 16.

---

## Этап 1. Панель по логотипу и свои чаты

### Task 1: Разделы приложения в shared и список своих чатов

**Files:**
- Create: `src/shared/appSections.ts`
- Create: `src/shared/agent/ownChats.ts`
- Modify: `src/renderer/src/lib/views.ts:9-20` (id разделов берутся из `APP_SECTIONS`)
- Test: `tests/agent/ownChats.test.ts`

**Interfaces:**
- Produces:
  - `APP_SECTIONS = ['work','notebook','release','browser','http','terminal','tools','settings'] as const`, `type AppSection`, `isAppSection(x: unknown): x is AppSection` — в `src/shared/appSections.ts`.
  - `ownChatRooms(rooms: readonly ChatRoom[], own: ReadonlySet<string>, isLocal: (id: string) => boolean): ChatRoom[]` — свои: локальные или отмеченные; сортировка по `last.at` убыв., без последнего — в конце.
  - `OWN_CHATS_KEY = 'qa.agent.ownChats'` (localStorage, массив id).

- [ ] **Step 1: Тест** `tests/agent/ownChats.test.ts`:
  - `ownChatRooms` берёт локальную комнату без отметки; берёт отмеченную серверную; не берёт комнату с `doc`/`space` без отметки; не берёт «бездомную» серверную без отметки; порядок — по `last.at` убыв.
- [ ] **Step 2:** запустить — FAIL (нет модуля).
- [ ] **Step 3:** реализовать `appSections.ts`, `ownChats.ts`; в `views.ts` `BAR_SECTIONS` проверяется `satisfies ReadonlyArray<{ id: Exclude<AppSection,'settings'>; … }>`, `View = AppSection` (дубля списков нет).
- [ ] **Step 4:** тест — PASS; `npm run typecheck` — без ошибок.
- [ ] **Step 5:** `git status` — изменены только перечисленные файлы.

### Task 2: Общий список чатов

**Files:**
- Create: `src/notebook/ui/ChatRoomList.vue` (поиск, разделы ленты, отметки ветка/форк, непрочитанные, контекстное меню — перенос из `SideChats.vue`)
- Modify: `src/notebook/screen/SideChats.vue` (становится обёрткой над `ChatRoomList`)

**Interfaces:**
- Produces: `<ChatRoomList :rooms="ChatRoom[]" :picked="string|undefined" :sections="boolean" draft-key="string" @pick="(r: ChatRoom)" @open="(r: ChatRoom)" />` — `sections=false` даёт плоский список без заголовков ленты; меню действий — через `useChatRoomActions()` как сейчас.

- [ ] **Step 1:** перенести разметку и логику строк из `SideChats.vue` в `ChatRoomList.vue`, `SideChats.vue` передаёт `chatRooms` и `chatPreview`.
- [ ] **Step 2:** `npm run typecheck` — без ошибок; `npx vitest run tests/notebook` — PASS.
- [ ] **Step 3:** сверка вида «Чаты» в блокноте до/после — `scripts/parity` (см. `.claude/rules/styles.md`), отличий нет.
- [ ] **Step 4:** `git status`.

### Task 3: Панель агента и логотип

**Files:**
- Create: `src/shared/agent/panel.ts` — `AGENT_PANEL_MODES = ['popup','docked'] as const`, `AGENT_PANEL_TABS = ['feed','own'] as const`, `PANEL_WIDTH = { min: 320, initial: 420, max: 760 }`, `clampPanelWidth(w: number, room: number): number`
- Create: `src/renderer/src/app/agent/agentPanelContext.ts` — `provideAgentPanel()`, `useAgentPanel()`: `{ open: Ref<boolean>, mode: Ref<AgentPanelMode>, tab: Ref<AgentPanelTab>, room: Ref<string|undefined>, width: Ref<number>, toggle(): void, show(room?: string): void }`; режим, вкладка, ширина — `storedRef` (`qa.agent.panel.*`)
- Create: `src/renderer/src/app/agent/AgentPanel.vue` (корень: заголовок + список + чат), `AgentPanelHeader.vue`, `NewOwnChatMenu.vue`
- Modify: `src/renderer/src/app/App.vue:195-198` — `.brand` → `<button>` без `-webkit-app-region:drag`, `@click="panel.toggle()"`, `title="Чат и агент"`; закреплённая панель — колонка слева от содержимого разделов; всплывающая — `Teleport` в `body`, слой в `popoverLayers`
- Test: `tests/agent/panel.test.ts`

**Interfaces:**
- Consumes: `ownChatRooms`, `OWN_CHATS_KEY` (Task 1); `ChatRoomList` (Task 2); `makeLocal` (`lib/localChatRooms.ts`), `chatMd` + `BlockChat` (как в `ChatPreview.vue`).
- Produces: `markOwnChat(id: string): void`, `ownChatIds: Ref<ReadonlySet<string>>` в `src/renderer/src/lib/ownChats.ts`.

- [ ] **Step 1: Тест** `clampPanelWidth`: меньше min → min; больше room−240 → room−240 (не меньше min); больше max → max.
- [ ] **Step 2:** FAIL → реализовать `panel.ts` → PASS.
- [ ] **Step 3:** панель: заголовок в одну строку (иконки вкладок «Лента»/«Свои», «Новый чат» с меню агентов, переключатель режима, ✕; подписи прячутся при узкой панели). Тело: если `room` выбран — `BlockChat` с кнопкой «назад к списку», иначе `ChatRoomList` (лента: `chatRooms`, `sections=true`; свои: `ownChatRooms`, `sections=false`). Двойной клик по чату документа в ленте — открыть заметку (`useChatRoomActions().open`).
- [ ] **Step 4:** новый свой чат: `makeLocal(id, 'Новый чат')` + агент выбранного профиля (как при добавлении агента в локальный чат сейчас) → `markOwnChat(id)` → `show(id)`.
- [ ] **Step 5:** Esc закрывает всплывающую панель только если она верхний слой; клик вне — не закрывает. Закреплённая: ручка ширины справа, `clampPanelWidth`.
- [ ] **Step 6:** `npm run typecheck`; проверка в скрытом профиле: клик по логотипу открывает/закрывает, оба режима, перетаскивание окна за `dragfill` работает.
- [ ] **Step 7:** `git status`.

## Этап 2. Контекст приложения и навигация

### Task 4: Снимок контекста (shared)

**Files:**
- Create: `src/shared/agent/appContext.ts`
- Test: `tests/agent/appContext.test.ts`

**Interfaces:**
- Produces:
  ```ts
  export type AppContextSnapshot =
    | { section: 'notebook'; note?: { path: string; title: string; selection?: string } }
    | { section: 'browser'; tab?: { id: string; url: string; title: string } }
    | { section: 'work'; day: string }
    | { section: 'http'; request?: { id: string; title: string } }
    | { section: 'terminal' | 'release' | 'tools' | 'settings' }
  export const appContextText = (s: AppContextSnapshot): string   // '<app-context>…</app-context>', ≤ 600 символов, выделение ≤ 300
  export const sameContext = (a?: AppContextSnapshot, b?: AppContextSnapshot): boolean
  export const SECTION_BRIEF: Record<AppSection, string>           // одна строка: что агент может делать в разделе
  ```
- [ ] **Step 1: Тест:** текст содержит название раздела по-русски и адрес/заметку/день; длинное выделение обрезано с «…»; `sameContext` различает смену вкладки и не различает одинаковые снимки; `SECTION_BRIEF` есть для каждого `APP_SECTIONS` (проверка ключей).
- [ ] **Step 2:** FAIL → реализовать (`switch` по `section` с `never`) → PASS.
- [ ] **Step 3:** `git status`.

### Task 5: Операции окна `where` и `navigate`

**Files:**
- Create: `src/renderer/src/lib/agent/appContextSources.ts` — `snapshotNow(): AppContextSnapshot` (таблица `Record<AppSection, () => AppContextSnapshot>`; источник — `view`/`onScreen` из `views.ts`, открытая заметка блокнота, активная вкладка `lib/browser.ts`, выбранный день `lib/useDay.ts`, HTTP — `lib/httpRuns.ts`)
- Create: `src/renderer/src/lib/agent/navigate.ts` — `navigateTo(section: AppSection, target?: NavTarget): Promise<AppContextSnapshot>`; `NavTarget = { note?: string; url?: string; tabId?: string; day?: string; request?: string }`; таблица обработчиков по разделу: `openPlace` + открыть объект (`openDay`, `openHttp`, открыть заметку, `window.qa`-открытие вкладки)
- Modify: `src/renderer/src/lib/mcpBridge.ts:35` — `OPS.where`, `OPS.navigate`

**Interfaces:**
- Produces: операции окна `ui('where', {}) → AppContextSnapshot`, `ui('navigate', { section, target? }) → AppContextSnapshot` (после перехода). Окно не выводится вперёд, фокус ОС не берётся.

- [ ] **Step 1:** реализовать, `npm run typecheck`.
- [ ] **Step 2:** в скрытом профиле вызвать операции через `window.qa` dev-хук (или временный тест-скрипт, не в репозитории): разделы переключаются, снимок верный.
- [ ] **Step 3:** `git status`.

### Task 6: Ход из панели: контекст, документ, подсказка «чат приложения»

**Files:**
- Modify: `src/shared/agent/turn.ts:14` — в `TurnRequest`: `app?: AppContextSnapshot`, `surface?: 'doc' | 'app'` (нет — `'doc'`)
- Modify: `src/shared/agent/contextPack.ts:23,77` — в `PackInput`: `surface`, `app?: string` (готовый `appContextText`), `sections?: string` (`SECTION_BRIEF` строками), `guides?: string` (каталог); для `surface='app'` первая строка системы — роль ассистента приложения, а не участника обсуждения документа; остальные правила те же
- Modify: `src/renderer/src/lib/agentContext.ts:90` — `turnRequestFor({…, surface?, focusNote?: string })`: при `surface='app'` и `caller==='owner'` — `app = snapshotNow()`, `doc` из `focusNote` (если чат сам не в заметке); при `caller!=='owner'` — без `app` и без `focusNote`
- Modify: `src/renderer/src/lib/agentTurns.ts:142` — комната из панели (`ownChatIds` или открыта в панели) → `surface='app'`, `focusNote` — путь открытой в блокноте заметки из `snapshotNow()`
- Create: `src/main/tools/appTools.ts` — `app_open(section, target?)` (`ui('navigate')`), `app_where()` (`ui('where')`); `access: 'run'`
- Modify: `src/main/mcpTools.ts:57` — `appTools(c)` в `qvarchTools`
- Test: `tests/agent/contextPack.test.ts` (дополнить или создать)

**Interfaces:**
- Consumes: `appContextText`, `SECTION_BRIEF` (Task 4); `ui('where'|'navigate')` (Task 5).
- Produces: `TurnRequest.app`, `TurnRequest.surface`; инструменты `app_open`, `app_where`.

- [ ] **Step 1: Тест** `buildPack`: `surface='app'` — система начинается с роли ассистента приложения и содержит `<app-context>` и строки разделов; `surface='doc'` — как раньше (снимок существующего начала строки); без `app` блока нет.
- [ ] **Step 2: Тест** (чистая функция `turnScope(caller, surface)` в `src/shared/agent/turn.ts` → `{ app: boolean; focusNote: boolean; navigate: boolean; risky: boolean }`): `owner/app` — всё true; `other/app` — всё false; `owner/doc` — `app:false, focusNote:false, navigate:true, risky:true`.
- [ ] **Step 3:** FAIL → реализовать → PASS; `npm run typecheck`.
- [ ] **Step 4:** `git status`.

### Task 7: Свежий контекст на каждом шаге

**Files:**
- Modify: `src/shared/agent/agentLoop.ts:65` — опция `beforeAnswer?: () => Promise<string | undefined>`: её текст дописывается к последнему результату шага (отдельной строкой) перед `session.answer`
- Modify: `src/main/agent/agentRunner.ts` (протоколы `anthropic`, `openai`) — `beforeAnswer` = снимок `ui('where')`, если `turnScope.app` и `!sameContext(prev, now)` → `appContextText(now)`
- Test: `tests/agent/agentLoop.test.ts`

**Interfaces:**
- Produces: `runAgentLoop({ …, beforeAnswer })` — используется ещё в Task 20 (сообщения во время хода).

- [ ] **Step 1: Тест:** фальшивая сессия с двумя шагами вызовов; `beforeAnswer` возвращает текст на первом шаге и `undefined` на втором — в `answer` первого шага последний результат оканчивается этим текстом, второго — без изменений; при нуле вызовов `beforeAnswer` не вызывается.
- [ ] **Step 2:** FAIL → реализовать → PASS.
- [ ] **Step 3:** `git status`.

## Этап 3. Реестр инструментов, риски, подтверждение

### Task 8: Метаданные инструментов и активный набор

**Files:**
- Create: `src/shared/agent/toolPolicy.ts`
- Modify: `src/main/mcp.ts:15` — `McpTool` получает `areas?: ToolArea[]`, `risk?: ToolRisk`
- Modify: все `src/main/tools/*Tools.ts`, `src/main/agent/turnTools.ts`, `harnessTools.ts` — проставить `areas`, `risk` (`risky`: `note_delete`-подобные, `cron_delete`, `page_eval`, `ext_remove`, `ext_put` с фоном/трафиком — через `risk: (args) => …`, отправка в Jira/почту, выполнение оболочки)
- Test: `tests/agent/toolPolicy.test.ts`

**Interfaces:**
- Produces:
  ```ts
  export const TOOL_RISKS = ['read', 'write', 'risky'] as const
  export const TOOL_AREAS = ['core', 'work', 'notebook', 'browser', 'http', 'terminal', 'release', 'tools'] as const
  export interface ToolMeta { name: string; areas?: readonly ToolArea[]; risk?: ToolRisk | ((args: Record<string, unknown>) => ToolRisk) }
  export const riskOf = (t: ToolMeta, access: ToolAccess, args: Record<string, unknown>): ToolRisk   // нет risk — из access: read→read, иначе write
  export const activeToolNames = (all: readonly ToolMeta[], section: AppSection | undefined, loaded: ReadonlySet<ToolArea>): Set<string>  // нет areas — как notebook
  export const AREA_BRIEF: Record<ToolArea, string>   // для каталога «tools_load»
  ```
- [ ] **Step 1: Тест:** `activeToolNames` для `browser` включает `core` + `browser`, не включает `work`; после `loaded={'work'}` — включает `work`; `section=undefined` (внешний клиент) — всё. `riskOf` с функцией по аргументам; без `risk` — по `access`.
- [ ] **Step 2:** FAIL → реализовать → PASS.
- [ ] **Step 3:** `tools_load(area)` — инструмент хода в `turnTools.ts` (`core`): добавляет раздел в `loaded` хода, отвечает списком имён.
- [ ] **Step 4:** в `agentRunner.ts` протоколы `anthropic`/`openai`: набор шага = `activeToolNames(...)`; `ModelSession.step(signal, tools?: ToolSpec[])` — `AnthropicSession`/`OpenAiSession` принимают набор шага (по умолчанию — из конструктора). `claude-code`/`harness` — полный набор.
- [ ] **Step 5:** ход, где `turnScope.risky === false`, не получает инструменты с `risk==='risky'` (а для функции риска — получает, но вызов с рискованными аргументами отклоняется без карточки). Тест на `filterForScope(tools, scope)` в `toolPolicy.ts`.
- [ ] **Step 6:** `npm run typecheck`; `git status`.

### Task 9: Подтверждение в слое инструментов

**Files:**
- Create: `src/shared/agent/approval.ts` — `ApprovalRequest { id: string; turn: string; room: string; agentName: string; tool: string; summary: string; args: string }`, `APPROVAL_ANSWERS = ['allow','allow-turn','deny','gone'] as const`, `approvalSummary(tool: string, args: Record<string, unknown>): string` (≤ 200 символов, без скрытых значений)
- Create: `src/main/agent/approval.ts` — `withApproval(tools: McpTool[], o: { turn: string; room: string; agentName: string; signal: AbortSignal; ask: (r: ApprovalRequest) => Promise<ApprovalAnswer> }): McpTool[]`
- Modify: `src/main/agent/agentRunner.ts` — обёртка после `touchedBy`; `ask` = `ui('approve', r)`; отмена хода → `ui('approveGone', {turn})`
- Create: `src/renderer/src/lib/agent/approvals.ts` — `pendingApprovals: ShallowRef<Map<string, ApprovalRequest>>`, `answerApproval(id, a)`; `OPS.approve`, `OPS.approveGone` в `mcpBridge.ts`
- Create: `src/notebook/blocks/chat/ChatApprovalCard.vue`; Modify: `ChatThread.vue` — карточки своей комнаты внизу ленты
- Test: `tests/agent/approval.test.ts`

**Interfaces:**
- Consumes: `riskOf` (Task 8).
- Produces: подтверждение работает для всех протоколов (инструмент ждёт в `run`).

- [ ] **Step 1: Тест** `withApproval` (фальшивый `ask`): `read`/`write` — без вопроса; `risky` + `allow` — выполнен; `deny` — ошибка «Отклонено пользователем», `run` исходного не вызван; `allow-turn` — следующий `risky` того же хода без вопроса; `signal.abort()` во время ожидания — ошибка «Остановлено», `ask` получает `gone` (через `approveGone`).
- [ ] **Step 2:** FAIL → реализовать → PASS.
- [ ] **Step 3:** карточка: «{агент} хочет: {summary}», кнопки «Разрешить», «До конца хода», «Отклонить» одной высоты; ответ — только у владельца (`createdBy`/агент свой); погасшая карточка — «прервано».
- [ ] **Step 4:** `npm run typecheck`; `git status`.

## Этап 4. Браузер и расширения

### Task 10: Действия на странице

**Files:**
- Create: `src/main/browser/pageActions.ts` — класс `PageActions` над `BrowserCore` (вкладка по id или активная): `tabs()`, `go(target: string | 'back' | 'forward' | 'reload', tabId?)`, `text(tabId?, offset?, limit?)`, `click(locator, tabId?)`, `type(locator, text, submit?, tabId?)`, `shot(tabId?) → { png: string /* base64 */ }`, `eval(js, tabId?)`; действия — через `webContents.executeJavaScript` / `sendInputEvent` со скриптом поиска элемента по локаторам формата `pageLook.ts`
- Create: `src/shared/browser/locator.ts` — `parseLocator(s: string): Locator` (role/text/css/label, как выдаёт `page_look`) — общий для main и тестов
- Create: `src/main/tools/browserTools.ts` — `browser_tabs`, `browser_go`, `page_text`, `page_click`, `page_type`, `page_shot`, `page_eval` (`risky`); `areas: ['browser']`; `page_look`, `page_inspect`, `browser_open` получают `areas: ['browser']` (без переноса)
- Modify: `src/main/mcpTools.ts` — `ToolCtx.browser: () => Promise<PageActions>`: если `app.browser` нет — `ui('navigate', {section:'browser'})` и ожидание `ensureBrowser(get, timeoutMs=15000)`; `browser_open` тоже вызывает `ui('navigate', {section:'browser', target:{tabId}})`
- Create: `src/shared/agent/waitFor.ts` — `waitFor<T>(get: () => T | undefined, o: { timeoutMs: number; stepMs: number; signal?: AbortSignal }): Promise<T>` (по событию нельзя — браузер создаётся окном)
- Test: `tests/browser/locator.test.ts`, `tests/agent/waitFor.test.ts`

**Interfaces:**
- Consumes: `clipText` (Task 18) для `page_text` — до Task 18 временно полный текст ≤ 30 000.
- Produces: `PageActions` (Task 11 использует `reapply` по вкладке).

- [ ] **Step 1: Тест** `parseLocator`: каждый формат `page_look` разбирается; мусор → ошибка с понятным текстом. `waitFor`: значение появилось на 3-м опросе → возвращено; тайм-аут → ошибка «Встроенный браузер не открылся за 15 с»; abort → «Остановлено».
- [ ] **Step 2:** FAIL → реализовать → PASS.
- [ ] **Step 3:** `PageActions`, инструменты; `npm run typecheck`.
- [ ] **Step 4:** проверка в скрытом профиле на локальной тестовой странице (`tests` фикстура или `data:`-страница): клик, ввод, текст, снимок — без вывода окна вперёд.
- [ ] **Step 5:** `git status`.

### Task 11: Инструменты расширений

**Files:**
- Create: `src/main/tools/extensionTools.ts` — `ext_list`, `ext_get(id)`, `ext_put(patch)`, `ext_reapply(tabId?)`, `ext_log(id, offset?)`, `ext_remove(id)` (`risky`); `areas: ['browser']`; через `app.browser.extensions` (`ExtensionsApi`)
- Create: `src/shared/extensions/extRisk.ts` — `extPutRisk(patch: Partial<BrowserExtension>, before?: BrowserExtension): ToolRisk` — `risky`, если появляется/меняется `background` или включается `strict`; иначе `write`
- Modify: `src/renderer/src/app/browser/extensions/ExtApiHelp.vue` — текст справки API вынести в `src/shared/extensions/apiHelp.ts` (`EXT_API_HELP: string`), компонент рендерит его; инструмент `ext_get` без id отдаёт `EXT_API_HELP` (один источник)
- Test: `tests/extensions/extRisk.test.ts`

- [ ] **Step 1: Тест** `extPutRisk`: только css/js — `write`; новый `background` — `risky`; тот же `background` без изменений — `write`; `strict: true` — `risky`.
- [ ] **Step 2:** FAIL → реализовать → PASS.
- [ ] **Step 3:** инструменты; `ext_put` сначала проверяет поля через `mergeExtension`; ответ — id, сайты, состояние фона; `npm run typecheck`; `git status`.

## Этап 5. «Моя работа»

### Task 12: Свободное время и плашка на интервал

**Files:**
- Create: `src/shared/tracker/freeSlots.ts`
- Test: `tests/tracker/freeSlots.test.ts`

**Interfaces:**
- Produces:
  ```ts
  export const MIN_PIECE_MS = 5 * 60_000
  export function freeSlots(entries: readonly Pick<Entry,'start'|'end'>[], from: Ms, to: Ms): Array<{ start: Ms; end: Ms }>
  export function placeBlock(entries: readonly Pick<Entry,'start'|'end'>[], start: Ms, end: Ms): { pieces: Array<{ start: Ms; end: Ms }> } | { error: string }
  ```
- [ ] **Step 1: Тест:** пустой день — один кусок; пересечение с одной плашкой — два куска; куски < 5 мин отброшены; полностью занято — `error` «Время занято: …» (с интервалами занятых плашек); `end <= start` — `error`; интервал через полночь — `error` «Плашка в пределах одного дня»; соприкосновение границ — не пересечение.
- [ ] **Step 2:** FAIL → реализовать → PASS; `git status`.

### Task 13: Инструменты «Моей работы»

**Files:**
- Modify: `src/main/tools/workTools.ts` — `work_block_add(day, start 'HH:MM', end 'HH:MM', kind, label, description?, task?)` (через `placeBlock`, каждый кусок — `saveEntry(..., { source: 'ai' })`), `work_block_edit(id, …)` — только `source==='ai'` и не тронутые пользователем, `task_add(title, description?, due?, project?)` (свои задачи Q-n, через main-сервис, что отдаёт `window.qa.tasks`), `task_list(status?)`, `day_tasks_set(day, keys[])` (через то же, что `setDayTasks`); `areas: ['work']`
- Modify: `src/shared/types.ts:46` — `Entry.aiDraft?: true` (ставится ИИ; любое сохранение плашки из интерфейса снимает)
- Modify: место сохранения плашки из окна (`src/main/tracker/dayEdits.ts`, вызов из IPC окна) — снимает `aiDraft`
- Test: `tests/tracker/workBlockAdd.test.ts` (на чистой части: разбор `HH:MM` + день → `Ms`, `canAiEdit(entry)`)

- [ ] **Step 1: Тест:** `parseDayTime('2026-12-19','09:30')` — локальное время; неверный формат — ошибка; `canAiEdit` — только `source==='ai' && aiDraft`.
- [ ] **Step 2:** FAIL → реализовать (чистая часть — `src/shared/tracker/aiBlocks.ts`) → PASS.
- [ ] **Step 3:** инструменты; обновление окна — существующее событие дня; `npm run typecheck`; `git status`.

### Task 14: Журнал активности и история дня

**Files:**
- Create: `src/shared/tracker/activity.ts` — `ACTIVITY_SOURCES = ['site','note','run','terminal','call','agent'] as const`, `ActivityEvent { at: Ms; source: ActivitySource; title: string; ref?: string }`, `activityByHour(events: readonly ActivityEvent[], day: string): Array<{ hour: number; items: Array<{ source; title; ref?; count: number }> }>` (одинаковые подряд схлопываются, ≤ 12 строк в час), `ACTIVITY_KEEP_DAYS = 30`
- Create: `src/main/tracker/activityLog.ts` — класс `ActivityLog` (`data/activity.db`, таблица `events(at, source, title, ref)`), `add(e)`, `day(day): ActivityEvent[]`, `prune(now)`; источники `note` и `terminal` пишутся здесь (правка заметки — из записи файла хранилища, не чаще раза в 5 мин на заметку; команда терминала — строка при Enter, без вывода); `site`, `run`, `call`, `agent` — читаются из существующих хранилищ при запросе дня (не дублируются)
- Modify: настройки трекера — переключатели источников `note`/`terminal` (раздел настроек «Моя работа», реестр разделов `app/settings/`)
- Create tool `activity_day(day)` в `workTools.ts`: `activityByHour` + `pulse` (была ли работа в часе)
- Test: `tests/tracker/activity.test.ts`

- [ ] **Step 1: Тест** `activityByHour`: события двух часов разложены; одинаковые подряд → `count`; > 12 в часе — 12 + строка «ещё N»; событие другого дня отброшено.
- [ ] **Step 2:** FAIL → реализовать → PASS.
- [ ] **Step 3:** `ActivityLog`, подключение источников, `prune` при старте; `npm run typecheck`; `git status`.

## Этап 6. База знаний

### Task 15: Куски заметок и ссылки

**Files:**
- Create: `src/shared/notebook/kbChunks.ts`
- Test: `tests/notebook/kbChunks.test.ts`

**Interfaces:**
- Produces:
  ```ts
  export interface KbChunk { heading: string; block?: { kind: string; name?: string }; lineFrom: number; lineTo: number; text: string }
  export const KB_CHUNK_MAX = 1500
  export function chunksOf(text: string): KbChunk[]           // разрез по заголовкам; огороженный блок — отдельный кусок с kind (и name=…); длинный абзац режется по строкам
  export const kbRef = (path: string, lineFrom: number, lineTo: number): string    // 'path#L10-L24'
  export function parseKbRef(ref: string): { path: string; lineFrom?: number; lineTo?: number }
  ```
- [ ] **Step 1: Тест:** заметка с двумя заголовками и блоком ```http name=login → 3 куска с верными строками и `block.kind='http'`, `name='login'`; кусок > 1500 режется по строкам; `parseKbRef(kbRef(...))` — обратимо; ссылка без строк → только `path`; пути с `#` в имени — разбирается последняя `#L`.
- [ ] **Step 2:** FAIL → реализовать → PASS; `git status`.

### Task 16: Индекс FTS5 и инструменты `kb_*`

**Files:**
- Create: `src/shared/notebook/kbQuery.ts` — `kbMatch(q: string): string | undefined` — запрос FTS5: слова (буквы/цифры, юникод) → `"слово"*`, для слов ≥ 5 букв — префикс без последних 2 букв (словоформы), соединение `OR`; спецсимволы выкидываются; пусто → `undefined`
- Modify: `src/main/vault/graphStore.ts` — `SCHEMA` +1; таблица `CREATE VIRTUAL TABLE kb USING fts5(path UNINDEXED, title, heading, block UNINDEXED, line_from UNINDEXED, line_to UNINDEXED, text, tokenize='unicode61 remove_diacritics 2')`; `put(...)` получает `chunks: KbChunk[]`; `remove`/`rename` чистят `kb`; `kbSearch(match: string, limit: number): Array<KbChunk & { path; title; score }>` (`bm25(kb, 0, 5, 3, 0, 0, 0, 1)`)
- Modify: `src/main/vault/vaultGraph.ts:133` — `chunksOf(text)` в `put`
- Create: `src/main/tools/kbTools.ts` — `kb_search(query, limit=12)` → строки `ref · title › heading [block] · snippet ≤ 200` + совпадения узлов графа (`SEARCH_KINDS`) как отдельные ссылки; `kb_read(ref, offset?)` → текст по строкам с номерами + свойства/теги заметки; `kb_related(ref|path)` → `vault.related` с причинами (`reasonText`); `areas: ['core']`, `access: 'read'`
- Modify: `src/main/agent/turnTools.ts` — убрать `notes_search`, `note_related` (заменены `kb_*`); `contextPack.ts` — упоминания в подсказке заменить на `kb_search`/`kb_read`/`kb_related`
- Test: `tests/notebook/kbQuery.test.ts`, `tests/main/kbIndex.test.ts` (GraphStore на временном файле)

- [ ] **Step 1: Тест** `kbMatch`: `расширения плеера` → содержит `"расширен"*` и `"плеер"*`; `a"b*c:-` не даёт синтаксиса FTS (результат применяется к реальной FTS5-таблице без ошибки); пустая строка и только символы → `undefined`.
- [ ] **Step 2: Тест** индекса: `put` двух заметок → `kbSearch(kbMatch('расширение'))` находит кусок с верными строками; заметка переименована → путь новый; удалена → не находится.
- [ ] **Step 3:** FAIL → реализовать → PASS.
- [ ] **Step 4:** `npm run typecheck`; `git status`.

## Этап 7. Ход агента

### Task 17: Сценарии в каталоге и `guides_read` для всех ходов

**Files:**
- Modify: `src/shared/agent/harness/builtinGuides.ts` — встроенные: `browser-extension` («Расширение для сайта»), `fill-day` («Заполнить занятость за день»), `site-check` («Проверить сайт»), `task-describe` («Завести задачу с описанием»), `kb-research` («Найти в базе знаний»); тело — порядок действий через инструменты этого плана
- Modify: `src/main/agent/harnessTools.ts` — фабрика инструмента чтения инструкций выносится, `harness_guides_read` входит в `core` каждого хода (одно имя, не два)
- Modify: `contextPack.ts` — `guides` (каталог: название + описание) для `surface='app'`
- Test: `tests/agent/builtinGuides.test.ts` — id уникальны, латиница; у каждого есть `summary` ≤ 120 символов

- [ ] Steps: тест → FAIL → реализовать → PASS → `git status`.

### Task 18: Обрезка результатов с догрузкой

**Files:**
- Create: `src/shared/agent/clip.ts` — `RESULT_MAX = 30_000`, `clipText(text: string, offset = 0, limit = RESULT_MAX): string` — кусок + строка `…обрезано: показано {a}–{b} из {n} символов, дальше — offset={b}` (резать по границе строки, если она в последних 10 %)
- Modify: `src/main/agent/agentRunner.ts` `callerOf` — результат любого инструмента через `clipText` (без offset); `kb_read`, `page_text`, `ext_log`, `doc_read`, `link_read` принимают `offset`
- Modify: `turnTools.ts:38` — заменить локальный `cut` на `clipText`
- Test: `tests/agent/clip.test.ts`

- [ ] **Step 1: Тест:** короткий текст без изменений; длинный — хвост с `offset=` и верными числами; `offset` за концом — «конец текста»; граница строки соблюдается.
- [ ] Steps: FAIL → реализовать → PASS → `git status`.

### Task 19: Журнал открытых ходов и «прервано»

**Files:**
- Create: `src/main/agent/openTurns.ts` — класс `OpenTurns` (`data/agent-open-turns.json`, атомарная запись `fsAtomic`): `begin({turn, room, agentName, at})`, `step(turn, tool)` (до вызова — намерение), `end(turn)`, `leftOver(): OpenTurn[]` (что осталось с прошлого запуска; читается один раз и очищается)
- Modify: `agentRunner.ts` — `begin` в начале `run`, `step` в обёртке инструмента до `run`, `end` в `finally`
- IPC: `agentLeftOver(): Promise<OpenTurn[]>` (`QaApi` + `QA_ROUTES`, обработчик в `src/main/ipc/agentIpc.ts`)
- Modify: `src/renderer/src/lib/agentTurns.ts` `startAgents` — для каждого оставшегося хода сообщение агента в комнату: «Ход прерван перезапуском приложения на шаге: {tool}. Повторите просьбу, если нужно.»
- Create: `src/shared/agent/openTurn.ts` — тип `OpenTurn`, `leftOverText(t: OpenTurn): string`
- Test: `tests/main/openTurns.test.ts`

- [ ] **Step 1: Тест:** `begin`+`step` без `end` → новый экземпляр на том же файле отдаёт ход в `leftOver()` с последним инструментом; второй вызов `leftOver()` — пусто; `end` → не остаётся; битый файл → пусто, без падения.
- [ ] Steps: FAIL → реализовать → PASS → `npm run typecheck` → `git status`.

### Task 20: Сообщения во время хода и строка состояния

**Files:**
- IPC: `agentSteer(turn: string, text: string): void` (send) и событие `onAgentStep(cb: (s: AgentStepNote) => void)`; `AgentStepNote { turn: string; room: string; tool?: string; waiting?: boolean }` в `src/shared/agent/turn.ts`
- Modify: `agentRunner.ts` — очередь `steer` на ход; `beforeAnswer` (Task 7) добавляет `Новое сообщение от {name}: {text}` перед снимком контекста; `onTrace` и ожидание подтверждения шлют `AgentStepNote`
- Modify: `src/renderer/src/lib/agentTurns.ts` — сообщение тому же агенту в комнате, где у него идёт ход (`agentWork`), уходит `agentSteer` и помечается обработанным (второй ход не запускается); протоколы со своим циклом (`claude-code`, `harness`) — как сейчас (очередь на следующий ход)
- Create: `src/notebook/blocks/chat/ChatAgentStatus.vue` — строка над полем ввода: «{агент} думает» / «вызывает {tool}» / «ждёт подтверждения», кнопка «стоп» (`stopAgentIn`)
- Test: `tests/agent/steer.test.ts` — чистая `steerText(name, text): string` и `takeSteer(queue): string | undefined` (`src/shared/agent/steer.ts`)

- [ ] Steps: тест → FAIL → реализовать → PASS → `npm run typecheck` → `git status`.

### Task 21: Сжатие длинной истории

**Files:**
- Create: `src/shared/agent/compact.ts` — `COMPACT_KEEP_RECENT = 12` (сообщений), `compactSplit(messages: PackMessage[], question: number, budget: number, summaryUpto?: number): { summarize: PackMessage[]; keep: PackMessage[] } | undefined` (нужно, только если история > 70 % бюджета; вопрос и последние 12 всегда в `keep`), `summaryPrompt(prev: string | undefined, part: PackMessage[]): string` (шаблон: Цель / Ограничения / Сделано / В работе / Решения / Дальше / Затронутые документы и ссылки — с аргументами вызовов из трасс)
- Modify: `src/main/agent/agentStore.ts` — `summaryOf(room, profile): { upto: number; text: string } | undefined`, `setSummary(...)` (`data/agent-summaries.json`)
- Modify: `agentRunner.ts` — перед `buildPack`: при `compactSplit` — один вызов модели без инструментов (`runner.summarize(profile, key, prompt, signal)`; для `claude-code`/`harness` — сжатие не делается, как сейчас обрезка `buildPack`); `PackInput.summary?: string` — в начале обсуждения «Сводка ранее: …»
- Test: `tests/agent/compact.test.ts`

- [ ] **Step 1: Тест:** короткая история → `undefined`; длинная → `keep` содержит вопрос и последние 12; `summaryUpto` — уже сжатое не сжимается повторно; шаблон содержит все 7 заголовков.
- [ ] Steps: FAIL → реализовать → PASS → `npm run typecheck` → `git status`.

## Этап 8. Сборка

### Task 22: Проверка и сборка

- [ ] **Step 1:** PowerShell: `fnm env --use-on-cd | Out-String | Invoke-Expression; fnm use 22.20.0; npm run typecheck` — без ошибок.
- [ ] **Step 2:** `npx vitest run` — всё PASS (вывод приложить).
- [ ] **Step 3:** поднять `version` в `package.json` (patch +1).
- [ ] **Step 4:** `npm run dist` → назвать файл `dist\Qvarch Assistant <версия> portable.exe`. Приложение не запускать, старые сборки не удалять.
- [ ] **Step 5:** `git status` — показать пользователю список изменённых файлов (без коммита).
