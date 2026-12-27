# Единая сессия агента — план реализации

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Агент помнит свою работу между ходами и перезапусками, сжимает контекст по ходу и сам продолжает после сбоя, одинаково у всех провайдеров.

**Architecture:** Единственная правда — журнал JSONL на диске, по одному на пару «чат + ИИ». Чистая логика в `shared/agent/session/` делает из журнала выборку под размер модели. Ядро в `main/agent/core/` (на `pi-agent-core` и `pi-ai`) перед каждым запросом берёт эту выборку; решения о повторе, контрольной точке и остановке принимает `SessionTurn`.

**Tech Stack:** Electron, TypeScript, Vue 3, vitest; новые `devDependencies`: `@earendil-works/pi-ai` и `@earendil-works/pi-agent-core`, обе ровно `1.12.0`.

**Spec:** `docs/superpowers/specs/2026-12-26-agent-session-design.md`

## Global Constraints

- **Не коммитить и не менять состояние git.** Вместо «commit» — `git status` и список изменённых файлов. Веток и worktree не создавать.
- Приложение не запускать и не закрывать, старые сборки не удалять, в Jira не писать.
- Код править через Edit/Write. Комментарии короткие, на английском; интерфейс и ошибки — по-русски; никаких названий локальных проектов.
- Нет цепочек `if / else if` по типу: таблица обработчиков или исчерпывающий `switch`. Наборы значений — `as const`. Файл до ~400 строк.
- `src/shared` — без DOM, Vue и Electron, импорты относительные.
- `@earendil-works/*` импортируется только в `src/main/agent/core/`, типы `pi` наружу не выходят.
- Значения: контрольная точка — 100 шагов, без человека — 3 подряд; повтор вызова — 3 (предупредить) и 5 (остановить); быстрых повторов — 2; ожидание связи — до 15 минут; автопродолжений без нового шага — 2; запас под ответ — 20 % окна, но не больше 16 000 токенов; свежая часть — 30 %, но не больше 20 000; результат — до 200 000 символов; журнал — до 50 МБ.
- Ход, который вызвал не владелец, журнал не читает и не пишет.
- Команды — в PowerShell после `fnm env --use-on-cd | Out-String | Invoke-Expression; fnm use 22.20.0`. `npm run typecheck` и `npx vitest run` независимы: запускать одновременно.

## Review Focus

1. Приложение упало посреди записи строки: следующая запись не склеивается с оборванной (задача 5).
2. Скрытое значение попало в журнал раньше, чем его скрыли: модели оно не уходит (задача 7).
3. Модель вернула несколько вызовов, «Стоп» нажат на втором: у каждого вызова есть результат, следующий запрос провайдер принимает (задачи 2 и 7).
4. Папка проекта у чата сменилась: Claude Code не продолжает сессию из старой папки (задача 10).
5. Человек нажал «Стоп» во время ожидания связи: ход заканчивается сразу и после перезапуска не оживает (задачи 7 и 8).

## Файлы

| Файл | Ответственность |
|---|---|
| `src/shared/agent/session/records.ts` | виды записей, разбор строки |
| `src/shared/agent/session/size.ts` | оценка размера и бюджет окна |
| `src/shared/agent/session/view.ts` | журнал → сообщения для модели |
| `src/shared/agent/session/news.ts` | что нового передать в этом ходе |
| `src/shared/agent/session/fold.ts` | план сжатия, запрос сводки |
| `src/shared/agent/session/flow.ts` | прерывания, контрольная точка, повтор вызова |
| `src/main/agent/session/sessionStore.ts` | файлы журналов |
| `src/main/agent/session/sessionTurn.ts` | один ход: журнал, сжатие, ядро, продолжение |
| `src/main/agent/session/sessionTools.ts` | инструмент `session_read` |
| `src/main/agent/core/core.ts` | интерфейс ядра |
| `src/main/agent/core/piCore.ts`, `piMessages.ts`, `piModels.ts` | реализация на `pi` |
| `src/main/agent/providerModels.ts` | списки моделей провайдеров |
| `src/shared/agent/agentSteps.ts` | общие типы шагов из `agentLoop.ts`, `STOPPED`, `untilAborted` |

---

### Task 1: Записи журнала и размер

**Files:** Create `records.ts`, `size.ts`; Test `tests/agent/session/records.test.ts`, `size.test.ts`

**Interfaces — Produces:**
```ts
export const RECORD_KINDS = ['turn', 'user', 'context', 'model', 'result', 'fold', 'tools'] as const
interface Base { n: number; turn: string; at: number }           // n — по порядку, с 1
export type TurnRecord = Base & { kind: 'turn'; phase: 'begin' | 'end'; places?: string[]; remote?: { id: string; cwd: string }; end?: TurnEnd; usage?: TurnUsage }
export type UserRecord = Base & { kind: 'user'; from: 'person' | 'agent' | 'app'; author: string; text: string; seq?: number }
export type ContextRecord = Base & { kind: 'context'; tag: string; text: string; print: string }
export type ModelRecord = Base & { kind: 'model'; text: string; thought?: string; calls: SessionCall[]; provider: string; model: string; stop?: string; native?: unknown }
export type ResultRecord = Base & { kind: 'result'; call: string; tool: string; text: string; state: ResultState; touches?: Touch[]; dropped?: true }
export type FoldRecord = Base & { kind: 'fold'; upto: number; text: string }
export type ToolsRecord = Base & { kind: 'tools'; names: string[] }
export interface SessionCall { id: string; name: string; input: Record<string, unknown> }
export const RESULT_STATES = ['ok', 'error', 'stopped', 'unknown'] as const
export const TURN_ENDS = ['done', 'stopped', 'failed', 'limit'] as const
export type SessionRecord = TurnRecord | UserRecord | ContextRecord | ModelRecord | ResultRecord | FoldRecord | ToolsRecord
export type NewRecord = /* SessionRecord без n и at, распределённо по объединению */
export function recordOf(line: string): SessionRecord | undefined  // не разобралась — undefined
export const RESULT_TEXT_MAX = 200_000

export function tokensOf(text: string): number                     // ceil(символы / 3)
export interface WindowBudget { window: number; reserve: number; recent: number }
export function budgetOf(window: number): WindowBudget
export class SizeScale { observe(estimated: number, actual: number): void; apply(estimated: number): number }
```
`SizeScale` — множитель «факт / оценка» последнего ответа, в пределах 0,5–2.

- [ ] **Step 1: Тесты.** `recordOf` читает каждую запись обратно без изменений; `recordOf('{"kind":"mod')`, `recordOf('{}')` и неизвестный `kind` дают `undefined`. Бюджет:
```ts
expect(budgetOf(8000)).toEqual({ window: 8000, reserve: 1600, recent: 2400 })
expect(budgetOf(200_000)).toEqual({ window: 200_000, reserve: 16_000, recent: 20_000 })
const s = new SizeScale(); s.observe(100, 150); expect(s.apply(200)).toBe(300)
s.observe(100, 900); expect(s.apply(100)).toBe(200)
```
- [ ] **Step 2:** `npx vitest run tests/agent/session` — FAIL (модулей нет).
- [ ] **Step 3:** Реализовать; разбор — таблица `Record<RecordKind, (x) => SessionRecord | undefined>`.
- [ ] **Step 4:** Та же команда — PASS; `npm run typecheck` — без ошибок.

### Task 2: Выборка и новое в ходе

**Files:** Create `view.ts`, `news.ts`; Modify `src/shared/agent/spec/part.ts`, все `src/shared/agent/parts/*.ts`, `src/shared/agent/contextPack.ts`; Test `tests/agent/session/view.test.ts`, `news.test.ts`, `tests/agent/contextParts.test.ts`

**Interfaces — Consumes:** записи задачи 1. **Produces:**
```ts
export const PART_RENEWS = ['steady', 'changed', 'turn'] as const   // ContextPart.renew, обязательное
export interface SessionPack { system: string; parts: Array<{ tag: string; renew: 'changed' | 'turn'; text: string }> }
export function buildSessionPack(p: PackInput): SessionPack        // steady и правила → system
export type ViewMessage =
  | { role: 'user'; text: string; n: number }
  | { role: 'model'; record: ModelRecord }
  | { role: 'result'; call: string; tool: string; text: string; error: boolean; n: number }
export interface ViewInput { records: readonly SessionRecord[]; edits: ReadonlyMap<number, string | null>; folded: ReadonlySet<number> }
export function viewOf(i: ViewInput): ViewMessage[]
export const printOf: (text: string) => string                      // отпечаток
export function newsOf(o: { records: readonly SessionRecord[]; pack: SessionPack; messages: readonly PackMessage[]; question: number }): NewRecord[]
export function editsOf(records: readonly SessionRecord[], messages: readonly PackMessage[]): Map<number, string | null>  // по seq; null — удалено
```

`renew` по частям: `steady` — link-formats, components, sections, guides, owner-instructions; `changed` — places, project-rules, memory, app-context, document, doc-links, beside, chat-docs; `turn` — harness, discussion, question. `discussion` и `question` в сессии заменяются записями `user`. `buildPack` остаётся для ходов чужих людей и внешних агентов.

- [ ] **Step 1: Тесты выборки.** Проверить по одному случаю на тест:
  - порядок: сводка последнего `fold` первой, записи до `upto` не входят;
  - у вызова без `result` появляется результат `error: true` с текстом «Прервано, неизвестно, выполнено ли. Сначала проверь состояние.»;
  - два вызова, результат есть только у первого — после `model` идут два `result` в порядке вызовов;
  - `folded` содержит номер результата → текст `[fs_read: выполнено, 5120 символов; полностью — session_read 14]`;
  - прошлая версия части с тем же `tag` → `<document>устарело, новая версия ниже</document>`;
  - `edits` с новым текстом меняет сообщение, с `null` убирает его;
  - `result` без своего `model` (он уже в сводке) не выводится.
- [ ] **Step 2: Тесты нового.** Второй ход с тем же документом не даёт `context`; изменённый документ даёт одну запись; часть `turn` пишется всегда; сообщения чата с `seq`, уже записанным в журнал, не повторяются; у пустого журнала передаётся вся переписка и `summary`; `editsOf` не считает удалённым сообщение старше самого раннего загруженного.
- [ ] **Step 3:** `contextParts.test.ts`: у каждой найденной части `renew` входит в `PART_RENEWS`.
- [ ] **Step 4:** `npx vitest run tests/agent` — новые тесты FAIL, затем реализовать, затем PASS. Нынешние тесты `buildPack` остаются зелёными без правок ожиданий.

### Task 3: Сжатие

**Files:** Create `fold.ts`; Test `tests/agent/session/fold.test.ts`

**Interfaces — Consumes:** `viewOf`, `budgetOf`, `tokensOf`. **Produces:**
```ts
export type FoldStep =
  | { do: 'fit' }
  | { do: 'results'; folded: Set<number> }                       // без модели
  | { do: 'summary'; upto: number; prev?: string; part: ViewMessage[] }
  | { do: 'drop'; upto: number }                                 // сводка не удалась
  | { do: 'tooBig'; window: number; takes: Array<{ what: string; tokens: number }> }
export function foldPlan(o: { records: readonly SessionRecord[]; edits: ReadonlyMap<number, string | null>; folded: ReadonlySet<number>; fixed: Array<{ what: string; tokens: number }>; budget: WindowBudget; scale: SizeScale; summaryFailed?: boolean; harder?: boolean }): FoldStep
export function foldPrompt(prev: string | undefined, part: readonly ViewMessage[]): string
export const FOLD_HEADINGS = ['Цель', 'Ограничения', 'Сделано', 'Решения', 'Дальше', 'Прочитанные и изменённые файлы'] as const
```
`fixed` — системная часть, инструменты, вопрос. `harder` — свежая часть вдвое меньше. `folded` только растёт и действует до следующего `fold`.

- [ ] **Step 1: Тесты** на окнах 8 000, 32 000 и 200 000: помещается → `fit`; десять больших результатов → `results`, и свежие в него не входят; не хватило → `summary`; `summaryFailed` → `drop`; `fixed` больше `window − reserve` → `tooBig` с составом по убыванию. Граница `upto` никогда не стоит между `model` и его `result`. Свойство: после применения шагов оценка не больше `window − reserve` на 200 случайных журналах с постоянным зерном.
- [ ] **Step 2:** `npx vitest run tests/agent/session/fold.test.ts` — FAIL → реализовать → PASS.

### Task 4: Прерывания и контрольная точка

**Files:** Create `flow.ts`; Test `tests/agent/session/flow.test.ts`

**Interfaces — Produces:**
```ts
export const CUTS = ['busy', 'offline', 'tooLong', 'auth', 'noMoney', 'noModel', 'refused', 'crashed', 'other'] as const
export type Cut = (typeof CUTS)[number]
export interface FlowState { waited: number; tries: number; stalls: number; checkpoints: number; shrunk: boolean }
export type FlowNext = { do: 'wait'; ms: number; say: string } | { do: 'shrink' } | { do: 'continue'; tell: string } | { do: 'stop'; say: string }
export function afterCut(cut: Cut, s: FlowState): FlowNext
export function atCheckpoint(s: FlowState, max: number): FlowNext   // max — точек без человека
export const checkpointText: (o: { steps: number; goal: string; repeated: string[] }) => string
export const resumedText: (tool?: string) => string
export class RepeatGuard { seen(call: SessionCall, result: string): 'ok' | 'warn' | 'stop' }
```
`busy`, `offline`: паузы 15, 30, 60, 120, 240 с, затем снова 240 с, пока сумма не больше 15 минут. `tooLong`: один раз `shrink`, потом `stop`. `crashed`, `other`: `continue`, при `stalls >= 2` — `stop`. `auth`, `noMoney`, `noModel`, `refused` — сразу `stop`. Новый законченный шаг обнуляет `waited`, `tries`, `stalls`; сообщение человека — ещё и `checkpoints`.

- [ ] **Step 1: Тесты:** таблица «причина → решение» по всем `CUTS`; сумма пауз ровно до 900 000 мс, дальше `stop`; третья контрольная точка — `continue`, четвёртая при `max = 3` — `stop`; `RepeatGuard`: третий одинаковый вызов с тем же ответом — `warn`, пятый — `stop`, другой ответ между ними сбрасывает счёт, порядок ключей в аргументах не важен.
- [ ] **Step 2:** `npx vitest run tests/agent/session/flow.test.ts` — FAIL → реализовать → PASS.

### Task 5: Хранилище

**Files:** Create `sessionStore.ts`; Test `tests/main/sessionStore.test.ts`

**Interfaces — Produces:**
```ts
export interface Journal { readonly records: readonly SessionRecord[]; add(r: NewRecord): SessionRecord; readonly broken?: string }
export class SessionStore {
  constructor(root: string)                                      // <папка данных>/agent-sessions
  open(room: string, agent: string): Journal                     // читает файл один раз за ход
  agentsOf(room: string): string[]
  fork(from: string, to: string): void
  reset(room: string, agent: string): void
  drop(room: string): void
  workDir(room: string, agent: string): string                   // постоянная папка для Claude Code без проекта
}
export const memoryJournal: () => Journal                        // ход не владельца
```
Имена папок и файлов — `encodeURIComponent` от id с заменой `*` и точки в начале. `add` пишет синхронно через `appendFileSync`: запись на диске до запуска инструмента.

- [ ] **Step 1: Тесты:** записанное читается новым `SessionStore`; номера продолжаются; оборванная последняя строка отбрасывается, и следующая запись начинается с новой строки; битая строка в середине → файл переименован в `*.broken-<время>`, журнал пуст, `broken` заполнен; `fork` копирует до последнего шага, у всех вызовов которого есть результат; `drop` удаляет только папку своей комнаты; id вида `a:b/../c` не выходит из корня; файл больше 50 МБ → у самых старых результатов до последнего `fold` текст убран, стоит `dropped: true`, вызовы остались.
- [ ] **Step 2:** `npx vitest run tests/main/sessionStore.test.ts` — FAIL → реализовать → PASS.

### Task 6: Ядро

**Files:** Create `core/core.ts`, `piCore.ts`, `piMessages.ts`, `piModels.ts`, `agentSteps.ts`; Modify `package.json`; Test `tests/main/agentCore.test.ts`, `tests/main/modelServerMock.ts`, `tests/main/coreImports.test.ts`

**Interfaces — Consumes:** `ViewMessage`, `ModelRecord`, `Cut`. **Produces:**
```ts
export interface CoreModel { protocol: 'anthropic' | 'openai'; provider: string; id: string; baseUrl?: string; key?: string; headers?: Record<string, string>; think?: ThinkSend; quiet?: JsonObject; window: number }
export interface CoreRun {
  model: CoreModel; system: string; signal: AbortSignal; maxSteps: number
  messages(): Promise<ViewMessage[]>                             // перед каждым запросом
  tools(): ToolSpec[]
  call(c: SessionCall): Promise<{ text: string; ok: boolean }>
  onModel(m: { text: string; thought?: string; calls: SessionCall[]; native: unknown; ms: number; usage?: TurnUsage; input?: number }): void
}
export type CoreEnd = { end: 'done' | 'steps' | 'stopped' } | { end: 'cut'; cut: Cut; text: string }
export interface AgentCore {
  run(r: CoreRun): Promise<CoreEnd & { note?: string }>
  ask(o: { model: CoreModel; system: string; prompt: string; signal: AbortSignal }): Promise<string>
}
export const piCore: AgentCore
```

Как подключить `pi` (проверено пробой):
- `transformContext` не берёт сообщения `pi`, а возвращает перевод `await messages()`; поэтому сообщение человека по ходу достаточно записать в журнал.
- Инструменты шага — через `prepareNextTurnWithContext`; `state.tools` и `prepareRequest` опаздывают.
- `toolExecution: 'sequential'`, лимит — `finishTurn`, вызов инструмента обёрнут в `untilAborted`.
- Серверу без ключа — ключ `'none'`; `maxRetries: 2`; `identity: { attribution: null }` и заголовок `User-Agent: Qvarch-Assistant`.
- Свой JSON рассуждений — `onPayload`. Отказ от настройки рассуждений и от инструментов: перенести нынешнее поведение `eased`, `toolsRefused`, `thinkRefused` с теми же пометками.
- `native` отправляется только той же паре «провайдер + модель», иначе сообщение собирается из `text` и `calls`.

- [ ] **Step 1:** `npm install -D -E @earendil-works/pi-ai@1.12.0 @earendil-works/pi-agent-core@1.12.0`; `npm ls` показывает ровно `1.12.0`.
- [ ] **Step 2: Тесты** на локальной заглушке двух протоколов: вызов и ответ; подключённый инструмент есть в следующем запросе; «Стоп» с зависшим инструментом — меньше 1 с, `end: 'stopped'`; стоп посреди ответа сохраняет сказанное через `onModel`; `maxSteps: 5` — ровно 5 запросов и `end: 'steps'`; `native` другой модели не уходит; у Anthropic есть `cache_control`; оборванные и неизвестные вызовы не выполняются. Ошибки: 401 → `auth`, 402 → `noMoney`, 404 → `noModel`, 429 и 500 → `busy` после трёх запросов, закрытый порт → `offline`, «context length exceeded» → `tooLong`.
- [ ] **Step 3:** `coreImports.test.ts`: `@earendil-works/` встречается в `src` только внутри `src/main/agent/core/`.
- [ ] **Step 4:** Тесты FAIL → реализовать → PASS; `npx electron-vite build` проходит, в `out/main` нет внешнего импорта `@earendil-works`.

### Task 7: Ход на журнале

**Files:** Create `sessionTurn.ts`, `sessionTools.ts`, `providerModels.ts`; Modify `agentRunner.ts`, `protocolRunners.ts`, `historyCompact.ts`, `turnTools.ts`, `contextPack.ts` (`PackMessage.agent?`), импорты из `agentLoop.ts`; Delete `sessions/anthropicSession.ts`, `sessions/openaiSession.ts`, `shared/agent/agentLoop.ts` и их тесты после переноса проверок; Test `tests/main/sessionTurn.test.ts`

**Interfaces — Consumes:** всё выше. **Produces:**
```ts
export class SessionTurn {
  constructor(o: { journal: Journal; others: () => Array<{ agent: string; name: string; journal: Journal }>; core: AgentCore; model: CoreModel; pack: SessionPack; request: TurnRequest; tools: McpTool[]; toolsNow: () => ToolSpec[]; news: () => Promise<string | undefined>; limits: { steps: number; checkpoints: number }; mask: (s: string) => string; signal: AbortSignal; say: (line: string) => void; wait?: (ms: number, s: AbortSignal) => Promise<void> })
  run(): Promise<{ text: string; note?: string; usage?: TurnUsage; end: TurnEnd }>
}
export function sessionTool(journals: () => Array<{ agent: string; journal: Journal }>): McpTool  // session_read {ref: '14' | '<ИИ>:14', offset?}
```
`ProtocolRunner.plain` становится `(p, key, system, prompt, signal) => Promise<string>`.

Порядок в `run()`: записать начало и `newsOf` → цикл {`foldPlan` до `fit` → `core.run` → решение `afterCut` / `atCheckpoint`} → записать конец. После `done` проверить `news()`: есть новое — ещё проход. Модельная запись — до вызова инструментов, результат — сразу после каждого. Шаги другого ИИ владельца, законченные после прошлого хода этого ИИ, — одной записью `user` от `agent`: по строке на вызов с номером.

- [ ] **Step 1: Тесты** с поддельным ядром и настоящим `SessionStore`:
  - второй ход видит полный результат `fs_read` первого, повторного вызова нет;
  - сообщение, пришедшее во время последнего ответа, получает ответ в том же ходе;
  - сжатие внутри хода на окне 8 000; полный текст отдаёт `session_read`;
  - `busy` → пауза через `wait` → продолжение с того же места, инструмент не вызван повторно;
  - «Стоп» во время `wait` — конец сразу, `end: 'stopped'`;
  - «Стоп» на втором из трёх вызовов — в журнале три результата, два последних `stopped`;
  - `caller !== 'owner'` — папка сессии не создана, в запросе нет ничего из журнала;
  - значение скрыли после записи в журнал — в запросе его нет;
  - второй ИИ видит строку шага первого и открывает результат по `<ИИ>:<номер>`; ход не владельца — ошибка доступа.
- [ ] **Step 2:** FAIL → реализовать → PASS.
- [ ] **Step 3:** Перевести `anthropic` и `openai` в `RUNNERS`. `anthropicModels` — через `GET /v1/models`; если `@anthropic-ai/sdk` больше никто не импортирует, убрать из `package.json`. Перенести проверки из `anthropicSession.test.ts`, `thinkingSessions.test.ts`, `agentLoop.test.ts`, `thinking.test.ts` на ядро; ни одна проверка поведения не пропадает.
- [ ] **Step 4:** `Grep` по `runAgentLoop|AnthropicSession|OpenAiSession|MAX_STEPS` в `src` — пусто. `npm run typecheck` и `npx vitest run` — PASS.

### Task 8: Продолжение после перезапуска

**Files:** Modify `shared/agent/openTurn.ts`, `main/agent/openTurns.ts`, `shared/agent/turn.ts`, `renderer/src/lib/agentTurns.ts`, `renderer/src/lib/harness/harnessDriver.ts`; Test `tests/main/openTurns.test.ts`, `tests/agent/session/resume.test.ts`

**Interfaces — Produces:**
```ts
// OpenTurn дополняется: caller: Caller; message: number (seq); reportTo?: string; harness?: true; resumed: number
export function resumePlan(t: OpenTurn): { do: 'resume'; tell: string } | { do: 'tell'; text: string } | { do: 'none' }
// TurnRequest.resume?: { tool?: string; resumed: number }
```
`resumed` растёт при каждом продолжении и обнуляется первым законченным шагом. `reportTo` теперь живёт на диске. Старый файл без новых полей даёт `tell`.

- [ ] **Step 1: Тесты:** ход владельца → `resume`; чужой → `tell` с нынешним текстом; `resumed: 2` → `tell` с причиной; harness → `none` (его ведёт драйвер); остановленный человеком ход в файле не остаётся; форк после продолжения возвращает итог в исходный чат.
- [ ] **Step 2:** Реализовать: `tellCutTurns` ставит `Job` с `resume` в очередь; в чат — «Приложение закрывалось во время работы — продолжаю». Драйвер harness после `interrupted` сам вызывает `resume`, не больше двух раз подряд без нового отчёта.
- [ ] **Step 3:** Тесты PASS, typecheck без ошибок.

### Task 9: Форк, удаление чата, начать заново

**Files:** Modify `shared/api/agentApi.ts`, `shared/ipc/routes.ts`, `main/ipc/agentIpc.ts`, `lib/chatActions.ts`, `lib/chat.ts`, `main/agent/chatTools.ts`; Test `tests/ipc/routes.test.ts`, `tests/agent/toolPolicy.test.ts`

**Interfaces — Produces:**
```ts
agentSessionFork(from: string, to: string): Promise<void>
agentSessionDrop(room: string): Promise<void>
agentSessionReset(room: string, agent: string): Promise<void>
agentSessionState(room: string, agent: string): Promise<SessionState | undefined>
agentSessionFold(room: string, agent: string): Promise<SessionState>
interface SessionState { used: number; window: number; parts: Array<{ what: string; tokens: number }>; folds: number; own?: true }  // own — контекстом управляет сам провайдер
```

- [ ] **Step 1: Тесты:** `chat_fork` входит в `activeToolNames(tools, [])`; `agentSessionReset` и `agentSessionFold` во время хода этого ИИ отклоняются с понятной ошибкой.
- [ ] **Step 2:** `forkChat` копирует сессии после создания форка; удаление чата владельцем удаляет сессии; временная потеря чата из списка сервера ничего не удаляет.
- [ ] **Step 3:** Тесты PASS.

### Task 10: Claude Code и внешние агенты

**Files:** Modify `claudeCode.ts`, `claudeFlags.ts`, `protocolRunners.ts`; Test `tests/main/claudeTurn.test.ts`, `claudeProcess.test.ts`

**Interfaces — Produces:**
```ts
// ClaudeTurn дополняется: session?: { id: string; resume: boolean }; cwd: string
export function remoteOf(records: readonly SessionRecord[], cwd: string): { id: string; resume: boolean } // новая — crypto.randomUUID()
```
Claude Code хранит сессии по рабочей папке. Поэтому `cwd` — первая папка чата, а без неё — `SessionStore.workDir`, а не временная папка. Временными остаются только файлы `mcp.json`, `system.md`, `settings.json`. `plain` работает с `--no-session-persistence`, как сейчас.

- [ ] **Step 1: Тесты:** первый ход — `--session-id <uuid>`, второй — `--resume <тот же>`; сменилась папка — новый id; Claude Code без этих флагов — прежний запуск и контекст из журнала; «No conversation found» → один повтор с новой сессией и контекстом из журнала; сообщение человека приходит в конце ответа инструмента и считается прочитанным после следующего шага модели; 20 минут без событий — остановка, а ход длиннее 20 минут с событиями продолжается; журнал содержит вызовы MCP и Read, Grep, Glob.
- [ ] **Step 2:** Реализовать; `takesNews: true`. У внешних агентов в журнал пишутся сообщения и рассказанные ими шаги, запрос не меняется.
- [ ] **Step 3:** Тесты PASS. Настоящий `claude -p` два раза подряд в папке scratchpad с пустым MCP: второй ответ знает слово из первого. Созданную этой проверкой сессию назвать в отчёте.

### Task 11: Интерфейс и настройки

**Files:** Create `src/notebook/blocks/chat/ChatContextFill.vue`; Modify `ChatComposerTools.vue`, `chatPort.ts`, `chatPortLocal.ts`, `AgentProfileForm.vue`, `profiles.ts` (`context?: number`), раздел настроек ИИ, `ChatMessageItem.vue`; Test `tests/shared/agent.test.ts`

**Interfaces — Produces:** `ChatPort.session?: { stateOf(room): SessionState | undefined; fold(room): Promise<void>; reset(room): Promise<void>; resume(m: ChatMessage): void }`; `windowOf(p: AgentProfile, catalog?: number): number` — поле профиля, затем каталог, затем `budget / 3` провайдера.

- [ ] **Step 1: Тесты:** `windowOf` по трём источникам; «Размер контекста» принимает 4 000–2 000 000, пустое — не задано; контрольная точка 10–1 000 шагов, точек без человека 0–20.
- [ ] **Step 2:** Значок заполнения — кольцо в строке инструментов ввода, только у ИИ с журналом; подсказка — проценты и состав; меню на `usePopover`: «Сжать сейчас», «Начать заново». Во время хода оба пункта выключены с объяснением. У `own` вместо процентов — «Контекстом управляет Claude Code».
- [ ] **Step 3:** «Продолжить» под сообщением об окончательной остановке; строки «сжато», «жду связи», «продолжаю» — в ходе работы ИИ.
- [ ] **Step 4:** Проверить в скрытом изолированном профиле с настоящим вводом с клавиатуры: меню открывается, Esc закрывает, на ширине панели 320 строка не переносится.

### Task 12: Итоговая проверка

- [ ] **Step 1:** Обновить `.claude/rules/contexts.md` и `main-ipc.md`: где журнал, ядро, как добавить часть с `renew`.
- [ ] **Step 2:** Одновременно `npm run typecheck` и `npx vitest run` — всё PASS.
- [ ] **Step 3:** Спросить владельца, какими профилями проверять, затем на Anthropic API, облачном OpenAI-совместимом сервере и локальной модели: память второго хода, сообщение по ходу, стоп, сжатие. Не проверено — этап не готов, так и сказать.
- [ ] **Step 4:** Поднять `version`, `npm run dist`, назвать файл `dist\Qvarch Assistant <версия> portable.exe`.
- [ ] **Step 5:** `git status` и список изменений владельцу. Не коммитить.
