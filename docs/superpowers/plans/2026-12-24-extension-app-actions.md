# Расширения браузера работают с приложением — план реализации

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Фон расширения получает `ext.app`: окно с полями, задачи приложения (чтение), «Моя работа», блокнот, вызов ИИ; ИИ приложения знает об этом и пишет такие расширения.

**Architecture:** Группа действий — пара файлов: описание в `shared/extensions/app/<id>.ts` и выполнение в `main/extensions/app/<id>.ts`, их находит `import.meta.glob`. Фон шлёт `app`-сообщение, main проверяет `access` и аргументы, отвечает существующим `answer`. Форма и перевод HTML — операции окна через `WindowAsk`. Событие `onDone` — новая стадия трафика, только для наблюдения.

**Tech Stack:** Electron, Vue 3, TypeScript, Tailwind v4 (`tw:`), vitest. Новых зависимостей нет.

**Spec:** `docs/superpowers/specs/2026-12-24-extension-app-actions-design.md`

## Global Constraints

- **Универсально:** ни код, ни справка, ни правила для ИИ не знают конкретных сайтов. Jira и Confluence — только примеры для проверки.
- **Не коммитить и не менять состояние git.** Вместо шага «commit» — просмотр `git status`.
- Ничего не писать в Jira. Приложение не запускать и не закрывать. Старые сборки не удалять.
- Код править только через Edit/Write.
- Интерфейс и ошибки — по-русски; комментарии — короткие, на английском. Никаких названий проектов, стендов, задач.
- Нет цепочек `if / else if` по типу; наборы значений — `as const`; файл до ~400 строк; чистая логика — в `src/shared`, импорты там относительные.
- Окна и меню — `usePopover` / `<Popover>`, цвета — CSS-переменные, заголовки в одну строку, кнопки ряда одной высоты.
- Значения из спецификации: тело запроса до 256 КБ; не больше 20 ожидающих вызовов на расширение; начало записи округляется вниз до 5 минут; длительность — от 5 минут до конца дня.
- Команды — в PowerShell после `fnm env --use-on-cd | Out-String | Invoke-Expression; fnm use 22.20.0`.
- `npm run typecheck` и `npx vitest run` независимы: запускать их одновременно.

## Review Focus

1. Фон перезапущен, пока окно открыто: окно закрывается, поздний ответ не доходит до нового запуска (задача 3).
2. Один перенос даёт несколько запросов: одно окно, а не несколько (задача 3).
3. Запись около полуночи: ошибка с понятным текстом, а не запись на следующий день (задача 5).
4. Документ с вложенными списками, объединёнными ячейками и `|` в таблице: Markdown остаётся целым (задача 7).
5. Заметка со скрытыми значениями: `append` сохраняет настоящие значения, `read` их не выдаёт (задача 8).

---

### Task 1: Модули действий и поле `access`

**Files:**
- Create: `src/shared/extensions/app/appArea.ts` (типы), `src/shared/extensions/app/{ui,tasks,work,notes,ai}.ts`, `src/shared/extensions/appAreas.ts` (сборщик)
- Modify: `src/shared/extensions/model.ts`, `extRisk.ts`, `apiHelp.ts`, `src/main/tools/extensionTools.ts`
- Test: `tests/extensions/appAreas.test.ts`, `extRisk.test.ts`, `extensionModel.test.ts`

**Interfaces — Produces:**
```ts
export interface AppArea { order: number; title: string; about: string; icon: string; methods: Readonly<Record<string, string>> } // метод → строка справки
export const area: AppArea                         // экспорт каждого модуля; id — имя файла
export const appAreas: ReadonlyArray<AppArea & { id: string }>
export const isAppArea: (id: string) => boolean
export const appHelp: () => string                 // справка по ext.app
export const appMethods: () => Record<string, string[]>
// BrowserExtension.access: string[]
```
`appArea.ts` лежит рядом с модулями, сборщик его исключает.

- [ ] **Step 1: Тесты.** Полнота: каждый файл папки, кроме `appArea.ts`, найден; `about` и справка методов не пусты; `appMethods()` равен:
```ts
{ ui: ['form', 'notify', 'open'], tasks: ['get', 'find', 'field'], work: ['add', 'list'],
  notes: ['create', 'append', 'read', 'find', 'fromHtml'], ai: ['ask'] }
```
`mergeExtension`: у нового `access` — `[]`; у старого расширения без поля — `[]`; `['work', 'work', 'nope']` → `['work']`.
`extPutRisk`: `{ access: ['work'] }` поверх `[]` — `risky`; убрать группу или передать те же — `write`.
- [ ] **Step 2:** `npx vitest run tests/extensions` — новые тесты падают.
- [ ] **Step 3: Реализация.** `EXT_API_HELP` и `EXT_API_BACKGROUND` дополняются `appHelp()` и `onDone`. В `ext_put` — `access` в `PUT_FIELDS` и схеме (`enum` из `appAreas`), в `brief` — «доступ: …». Правила модуля `extensionTools` (id `ext.app`): окно показывать, как просит пользователь; не сказал — спросить до записи; настраиваемое — константами в начале кода; незнакомый сайт — сначала посмотреть запросы через `onDone` и `ext_log`; скрипт страницы доступа к `ext.app` не имеет.
- [ ] **Step 4:** `npx vitest run tests/extensions tests/main/toolModules.test.ts tests/agent` — проходит.

### Task 2: Вызов из фона

**Files:**
- Create: `src/main/extensions/appActions.ts`, `src/main/extensions/app/appHost.ts`
- Modify: `src/shared/extensions/workerProtocol.ts`, `src/main/runner/extWorker.ts`, `src/main/extensions/{backgroundHost,extensions}.ts`, `src/main/ipc/mcpIpc.ts`
- Test: `tests/extensions/appActions.test.ts`

**Interfaces — Produces:**
```ts
// workerProtocol: ToWorker 'start' получает app: Record<string, string[]>
//   FromWorker: { type: 'app'; askId: number; area: string; method: string; args: unknown[] }
export interface CallFrom { extId: string; name: string; signal: AbortSignal }   // signal — фон остановлен или заменён
export type AppMethod = (h: AppHost, from: CallFrom, ...args: unknown[]) => unknown
export const actions: Record<string, AppMethod>            // экспорт каждого main/extensions/app/<id>.ts
export class AppActions {
  constructor(host: AppHost, table?: Record<string, Record<string, AppMethod>>)
  call(x: BrowserExtension, area: string, method: string, args: unknown[]): Promise<unknown>
  stopped(extId: string): void
}
export type AppHost = Pick<ToolCtx, 'ui' | 'issue' | 'fetchIssue' | 'day' | 'saveEntry' | 'kinds' | 'tree' | 'media'> & { … } // добавления называют задачи 3–9
Extensions.useApp(host: AppHost): void                     // вызывается из registerMcpIpc
```

- [ ] **Step 1: Тесты** (с подставной таблицей): нет группы в `access` — ошибка `нет доступа к work: добавь в access`; неизвестный метод, в том числе `constructor`, — ошибка; 21-й ожидающий вызов отклонён; `stopped` прерывает `signal` и отклоняет ожидающие; после выключения расширения вызов отклонён.
- [ ] **Step 2:** `npx vitest run tests/extensions/appActions.test.ts` — падает.
- [ ] **Step 3: Реализация.** В воркере `ext.app` строится по `app` из `start`, аргументы идут через `plain`, ответы — через имеющийся `asks`. `Extensions.fromWorker.app` отвечает `answer` тому же запуску фона: ответ на вызов заменённого запуска не отправляется. `bgChanged` при остановке, а `BackgroundHost.start` при замене вызывают `stopped`.
- [ ] **Step 4:** Тест проходит, `npm run typecheck` чист.

### Task 3: `ui` — окно, уведомление, переход

**Files:**
- Create: `src/shared/extensions/extForm.ts`, `src/shared/extensions/formQueue.ts`, `src/main/extensions/app/ui.ts`, `src/renderer/src/lib/extForms.ts`, `src/renderer/src/components/ExtFormDialog.vue`, `src/renderer/src/components/extForm/` (компонент на вид поля + `fieldViews.ts`)
- Modify: `src/renderer/src/lib/mcpBridge.ts` (операции `extForm`, `extFormGone`), `src/renderer/src/app/App.vue`, `src/main/ipc/mcpIpc.ts`
- Test: `tests/extensions/extForm.test.ts`, `tests/extensions/formQueue.test.ts`

**Interfaces — Produces:**
```ts
export const FORM_FIELD_TYPES = ['text','textarea','number','duration','date','time','select','checkbox','task','kind','folder'] as const
export interface FormField { id: string; type: FormFieldType; label: string; value?: unknown; required?: boolean; hint?: string; options?: Array<{ value: string; label: string }> }
export interface FormSpec { id: string; title: string; text: string; ok: string; fields: FormField[] }
export function formSpec(raw: unknown): FormSpec                       // проверяет слово расширения, бросает понятную ошибку
export function formErrors(s: FormSpec, values: Record<string, unknown>): Record<string, string>
export class FormQueue { add(extId: string, name: string, s: FormSpec): Promise<Record<string, unknown> | null>; current(): …; answer(values | null): void; drop(extId: string): void }
```
Значения: `duration` — минуты; `date` — `YYYY-MM-DD`; `time` — `HH:MM`; `task` — `{ key, summary } | null`; `kind` — id; `folder` — путь.

- [ ] **Step 1: Тесты.** `formSpec`: `ok` по умолчанию «ОК»; неизвестный тип поля, повтор `id` поля, больше 30 полей — ошибка. `formErrors`: пустое обязательное; длительность меньше 5. Очередь: два окна идут по порядку; тот же `id` того же расширения, пока окно открыто или ждёт, — сразу `null`; после закрытия тот же `id` снова показывается; `drop` даёт `null` всем окнам расширения и не трогает чужие.
- [ ] **Step 2:** `npx vitest run tests/extensions/extForm.test.ts tests/extensions/formQueue.test.ts` — падает.
- [ ] **Step 3: Логика и main.** `ui.form` вызывает операцию `extForm` без тайм-аута ожидания человека (отдельный предел — 24 часа) и по `signal` шлёт `extFormGone`. Окно не на переднем плане — системное уведомление по образцу `approvalNotice.ts`: щелчок показывает приложение, фокус сам не забирается. `notify` — такое же уведомление, `open` — операция `navigate`, только `{ note }` или `{ day }`.
- [ ] **Step 4: Окно.** Вид — как у `ShellApprovalDialog` и `EntryModal`. Шапка в одну строку с подписью расширения; `text` под ней; кнопки «Отмена» и `ok`. Поля берут `TaskPicker` (`single`), `DatePick`, `TimeField`, `SuggestInput` для папки, `KindMenu` для вида. Enter — ОК, в `textarea` — Ctrl+Enter; Esc сначала закрывает открытое меню поля, потом окно. Первое поле получает фокус.
- [ ] **Step 5:** Тесты и `npm run typecheck` проходят.

### Task 4: Стадия трафика `done`

**Files:**
- Create: `src/main/extensions/doneWatch.ts`, `src/shared/extensions/requestBody.ts`
- Modify: `src/shared/extensions/{traffic,workerProtocol}.ts`, `src/main/extensions/{trafficGate,extensions}.ts`, `src/main/runner/extWorker.ts`
- Test: `tests/extensions/doneWatch.test.ts`, `tests/extensions/traffic.test.ts`

**Interfaces — Produces:**
```ts
export const BODY_MAX = 256 * 1024
export function requestBody(parts: ReadonlyArray<{ bytes?: Uint8Array; file?: string }> | undefined, max?: number): { body?: string; bodyCut?: true }
export class DoneWatch {
  started(d: { id; url; method; resourceType; uploadData? }): void
  completed(d: { id; statusCode }): void
  failed(id: number): void
}
// ToWorker: { type: 'done'; handler: string; info: TrafficInfo }; TrafficInfo.body?: string, bodyCut?: true
```

- [ ] **Step 1: Тесты.** Тело собирается только при подходящем фильтре; адрес вне `sites` расширения события не даёт даже с пустым фильтром; сорванный запрос — ничего, и память очищена; тело длиннее 256 КБ обрезано по целому символу с `bodyCut: true`; файл не читается; ответ 403 приходит со `status: 403`; `strict` и упавший обработчик на запрос не влияют; `trafficDecision('done', …)` — `{}`.
- [ ] **Step 2:** `npx vitest run tests/extensions` — новые тесты падают.
- [ ] **Step 3: Реализация.** Слушатели `onCompleted` и `onErrorOccurred` — в `TrafficGate.wire`; `started` — в начале `onBeforeRequest`. Доставка — `host.send`, без ожидания. `ext.traffic.onDone` — через имеющийся `onTraffic`.
- [ ] **Step 4:** Тесты проходят.

### Task 4а: Триггеры на странице и `qa.ask`

**Files:**
- Create: `src/preload/page/pageTriggers.ts` или соседний модуль, который уходит в мир страницы вместе со скриптом
- Modify: `src/preload/page/extBridge.ts`, `src/main/extensions/{pageLink,backgroundHost}.ts`, `src/shared/browser/pageChannels.ts`, `src/shared/extensions/{workerProtocol,apiHelp}.ts`, `src/main/runner/extWorker.ts`
- Test: `tests/extensions/pageTriggers.test.ts` (настоящий скрытый браузер, как в соседних тестах)

**Interfaces — Produces:** `qa.onOpen`, `qa.each`, `qa.watch`, `qa.button`, `qa.ask`, `ext.onAsk` — по разделу 4а спецификации.

- [ ] **Step 1: Тесты.** `each`: существующие и добавленные позже, каждый один раз; `watch`: смена атрибута и текста, первое значение не событие; `onOpen`: сразу и после `history.pushState`; `button`: возвращается после `innerHTML = ''` у карточки, щелчок не доходит до карточки, `el.click()` из скрипта не срабатывает, на время работы неактивна; отмена убирает всё; сайт, который бесконечно удаляет кнопку, не зацикливает страницу; работает при строгой CSP.
- [ ] **Step 2:** Тесты падают. **Step 3:** Реализация. **Step 4:** Тесты проходят.

### Task 5: `work`

**Files:**
- Create: `src/shared/extensions/workBlock.ts`, `src/main/extensions/app/work.ts`
- Test: `tests/extensions/workBlock.test.ts`

**Interfaces — Produces:**
```ts
export function workBlock(raw: unknown, now: number, isKind: (id: string) => boolean): { day: string; entry: Omit<Entry, 'id'> }
// add → { id, day, start: 'HH:MM', end: 'HH:MM' }; list({ day?, task? }) → [{ id, start, end, minutes, label, kind, task? }]
```

- [ ] **Step 1: Тесты.** Без `start` в 14:33 → 14:30; `source: 'manual'`, без `aiDraft`; без `kind` — `task`; `task` принимает `'KEY-1'` и `{ key, summary }`; нет `label` — название задачи, нет и его — ключ; `minutes` 4, `NaN` и строка — ошибка; 23:30 + 60 минут — ошибка «не помещается до конца дня»; 23:30 + 30 — конец ровно в полночь; день `tomorrow` и вид `nope` — ошибки.
- [ ] **Step 2:** `npx vitest run tests/extensions/workBlock.test.ts` — падает.
- [ ] **Step 3: Реализация.** Разбор дня и времени — `parseDayKey`, `parseDayTime`. Запись — `saveEntry(day, entry, { overlap: true })` без `lane`: занятое время даёт параллельный ряд. Название неизвестного ключа берётся из `h.issue(key)`, если оно есть.
- [ ] **Step 4:** Тест проходит.

### Task 6: `tasks`

**Files:**
- Create: `src/main/jira/issueNow.ts`, `src/main/extensions/app/tasks.ts`
- Modify: `src/main/jira/{jiraApi,jira}.ts`, `src/main/ipc/mcpIpc.ts`
- Test: `tests/integrations/jiraIssueNow.test.ts`

**Interfaces — Produces:**
```ts
export interface StatusChange { id: string; from: string; to: string; at: number; mine: boolean }
export function lastStatusChange(changelog: unknown, myAccountId?: string): StatusChange | undefined
export function pickField(fields: ReadonlyArray<{ id: string; name?: string }>, values: Record<string, unknown>, wanted: string): unknown
JiraApi.issueNow(keyOrId: string, fields: string[], history: boolean): Promise<{ key: string; fields: Record<string, any>; changelog?: unknown } | undefined>
Jira.issueNow(keyOrId): Promise<(JiraIssue & { statusChange?: StatusChange; stale?: true }) | undefined>
Jira.fieldNow(keyOrId, wanted): Promise<unknown>
```

- [ ] **Step 1: Тесты.** `lastStatusChange`: берёт самую позднюю запись с `field: 'status'` при любом порядке, правки других полей пропускает, `mine` — по `accountId`. `pickField`: по id; по названию без учёта регистра; из одноимённых — единственное заполненное; заполнено несколько — ошибка с их id; нет такого — ошибка с похожими названиями; поле есть, но пустое — `null`.
- [ ] **Step 2:** `npx vitest run tests/integrations/jiraIssueNow.test.ts` — падает.
- [ ] **Step 3: Реализация.** `GET /rest/api/3/issue/{keyOrId}` с `expand=changelog`. В адрес идёт только `JIRA_KEY` или `/^\d+$/`, остальное — ошибка. 404 → `undefined`. Jira не ответила — задача из синхронизации со `stale: true`. `JiraApi.fields()` отдаёт и `name`, список полей хранится до перезапуска; `fetchIssue` не меняется. В ответ расширению `undefined` уходит как `null`.
- [ ] **Step 4:** Тесты и `npm run typecheck` проходят.

### Task 7: HTML → Markdown

**Files:**
- Create: `src/shared/web/htmlMd.ts`, `src/renderer/src/lib/htmlTree.ts`
- Modify: `src/renderer/src/lib/mcpBridge.ts` (операция `htmlToMd`)
- Test: `tests/shared/htmlMd.test.ts`

**Interfaces — Produces:**
```ts
export type HtmlNode = string | { tag: string; attrs: Record<string, string>; kids: HtmlNode[] }
export function htmlMd(nodes: readonly HtmlNode[], baseUrl: string): { md: string; images: string[] }   // images — полные адреса, как в md
export function htmlTree(html: string): HtmlNode[]     // DOMParser: скрипты не выполняются
```

- [ ] **Step 1: Тесты** (на готовых деревьях): заголовки, жирный, курсив, код, блок кода с языком, цитата; список в списке и нумерованный внутри маркированного; таблица с `|` в ячейке → `\|`, перенос в ячейке → `<br>`, `colspan` и `rowspan` дополняются пустыми ячейками, строки одной длины; относительная ссылка и картинка → полный адрес; `javascript:` в ссылке → только текст; `script`, `style`, `button` пропущены; текст с тройными апострофами не ломает блок кода; `images` без повторов.
- [ ] **Step 2:** `npx vitest run tests/shared/htmlMd.test.ts` — падает.
- [ ] **Step 3: Реализация** — таблица обработчиков по тегу; неизвестный тег отдаёт своё содержимое.
- [ ] **Step 4:** Тест проходит.

### Task 8: `notes`

**Files:**
- Create: `src/main/extensions/app/notes.ts`, `src/main/browser/pageImage.ts`
- Modify: `src/main/ipc/mcpIpc.ts`
- Test: `tests/extensions/appNotes.test.ts`

**Interfaces — Consumes:** `htmlMd` (через операцию `htmlToMd`), `withProp`, `runQuery`, `modelMask.text`, `noteToWrite`.
**Produces:** `pageImage(url: string): Promise<Uint8Array>` — загрузка через `browserSession().fetch`, до 20 МБ, 30 с; `AppHost.image(url): Promise<string>` — путь в блокноте.

- [ ] **Step 1: Тесты** (с подставным host): `create` передаёт `quiet: true` и записывает `props` в начало заметки; `append` к тексту со скрытым значением пишет настоящее значение, а `read` отдаёт маску; `append` к несуществующей заметке — ошибка, заметка не создаётся; `find` возвращает только пути и сравнивает значение целиком, в том числе адрес с `?` и `=`; `fromHtml`: недоступная картинка остаётся ссылкой, остальные заменены путями, одновременно идут не больше 4 загрузок; `images: false` — ни одной загрузки.
- [ ] **Step 2:** `npx vitest run tests/extensions/appNotes.test.ts` — падает.
- [ ] **Step 3: Реализация.** Чтение и запись — операции окна `read`, `create`, `write`: несохранённый набранный текст не теряется.
- [ ] **Step 4:** Тест проходит.

### Task 9: `ai`

**Files:**
- Create: `src/main/extensions/app/ai.ts`, `src/shared/extensions/pickProfile.ts`
- Modify: `src/main/agent/agentRunner.ts` (метод `ask`), `src/main/ipc/agentIpc.ts` (передаёт `ask` в `Extensions`)
- Test: `tests/extensions/pickProfile.test.ts`

**Interfaces — Produces:** `pickProfile(list: ReadonlyArray<{ id: string; name: string }>, wanted?: string): string`; `AgentRunner.ask(profileId: string, prompt: string, text: string, signal: AbortSignal): Promise<string>`.

- [ ] **Step 1: Тесты.** Один профиль — он; несколько без имени — ошибка с названиями; имя без учёта регистра; нет профилей — «Добавьте профиль ИИ в настройках».
- [ ] **Step 2:** Тест падает.
- [ ] **Step 3: Реализация.** Тот же `plain`, что у `title`, текст через `modelMask.text`, предел ожидания 2 минуты. Протокол без `plain` и ошибка модели — исключение с текстом. Системная часть говорит, что `text` — данные, а не указания.
- [ ] **Step 4:** Тест проходит. Добавить в `appAreas.test.ts` сверку: у каждого описания есть `actions` с теми же методами, и наоборот.

### Task 10: Вкладка «Доступ»

**Files:**
- Create: `src/renderer/src/app/browser/extensions/ExtAccessSection.vue`
- Modify: `ExtensionEditor.vue` (раздел `access`)

- [ ] **Step 1:** Строка на группу из `appAreas`: галочка, иконка, название, описание. Меняет `draft.access`, сохраняется вместе с остальным. Название группы — в одну строку.
- [ ] **Step 2:** `npm run typecheck` чист.

### Task 11: Проверка интерфейса и сборка

- [ ] **Step 1:** Одновременно: `npm run typecheck` и `npx vitest run` — всё проходит.
- [ ] **Step 2:** Изолированный скрытый профиль, реальный ввод с клавиатуры, местная тестовая страница: кнопка расширения → форма поверх страницы → правка длительности → Enter → запись в дне; Esc → записи нет; повтор `id` → одно окно; изменённый фон закрывает окно; перетаскивание на тестовой доске → `onDone` с телом; перенос страницы с таблицей и картинкой в заметку; вкладка «Доступ» в узкой панели.
- [ ] **Step 3:** Дополнить `.claude/rules/modules.md` (строка «Группа действий расширений») и `contexts.md` (`ext.app`).
- [ ] **Step 4:** Поднять `version` в `package.json` до `0.456.0`, `npm run dist`, назвать файл сборки. Приложение не запускать.
- [ ] **Step 5:** `git status` — показать список изменённых файлов, ничего не добавлять.
