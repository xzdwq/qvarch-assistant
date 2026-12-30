# Граф и индекс приложения, `app_find` — план этапа 1

> **Исполнителю:** выполнять по задачам навыком superpowers:executing-plans или superpowers:subagent-driven-development. Шаги отмечаются `- [ ]`.

**Цель:** ИИ одним запросом находит заметки, доски, задачи, блоки времени, HTTP-запросы и чаты вместе с их связями и причинами связей.

**Устройство:** нынешний `data/graph.db` дополняется таблицами объектов и их связей. Каждый вид данных — модуль: описание в `shared/things/<вид>/thing.ts`, чтение в `main/things/<вид>.ts`. `AppGraph` в main ищет и обходит связи; инструмент `app_find` отдаёт результат ИИ.

**Технологии:** TypeScript, `node:sqlite` (FTS5), vitest. Новых зависимостей нет.

**Дизайн:** [2026-12-29-search-graph-and-actions-design.md](../specs/2026-12-29-search-graph-and-actions-design.md)

## Общие ограничения

- Никаких команд git, меняющих состояние. Шагов «закоммитить» нет: в конце задачи — только проверка.
- Приложение не запускать. Код — через Edit/Write, не через heredoc / sed / `node -e`.
- Файл до ~400 строк; комментарии короткие, на английском; тексты для ИИ и человека — на русском.
- Нет `if / else if` по виду объекта; нет ручных списков видов. Импорты в `src/shared` — только относительные.
- Без названий локальных проектов, стендов и задач: в тестах `ABC-12`, `example.com`.
- Скорость на 5 000 заметок и 50 000 объектов: названия и связи — до 50 мс, текст заметок — до 200 мс.
- Порция индексирования — не дольше `SLICE.budgetMs` (12 мс), дальше пауза.
- В индекс не идут: Сейф, сообщения чатов, заголовки, тела, переменные, авторизация и значения параметров HTTP, буфер обмена, терминал, пароли.

Проверка каждой задачи: свой тест `npx vitest run <файл>` и `npx tsc --noEmit -p tsconfig.node.json`. Команды независимы, запускать одновременно.

## Что может сломаться у человека

1. **«Связи» заметки засорились:** у всех заметок с HTTP-блоком появилась общая связь. Ожидание: список как раньше (задача 2).
2. **Скрытое осталось в старом индексе** после обновления. Ожидание: индекс пересобран, следов нет (задача 2).
3. **Популярный узел** (сайт в 3 000 объектов) связал всё со всем или подвесил поиск. Ожидание: через него дальше не идём (задача 5).
4. **Блок времени удалён или перенесён на другой день**, а поиск показывает старый. Ожидание: старого нет (задача 4).
5. **Один источник не читается** (битый `http.json`). Ожидание: остальное ищется, прежние строки источника сохраняются (задача 4).

## Файлы

| Файл | За что отвечает |
|---|---|
| `src/shared/things/thing.ts` | типы: вид, объект, связь, запрос, ответ |
| `src/shared/things/things.ts` | сборщик видов |
| `src/shared/things/<вид>/thing.ts` | название, иконка, порядок, описание, узел объекта |
| `src/shared/things/matchWords.ts` | слова запроса: регистр, `ё`, словоформы, раскладка, вес |
| `src/shared/things/walk.ts` | обход связей и их вес, без базы |
| `src/main/vault/graphDb.ts` | открытие `graph.db`, схема, пересборка (из `graphStore.ts`) |
| `src/main/things/thingStore.ts` | таблицы объектов и связей |
| `src/main/things/thingSource.ts`, `sources.ts` | тип источника и сборщик |
| `src/main/things/<вид>.ts` | чтение данных вида |
| `src/main/things/thingIndexer.ts` | фоновое обновление |
| `src/main/things/appGraph.ts` | поиск и связи по всему |
| `src/main/tools/searchTools.ts` | `app_find` |

Виды: `note`, `board`, `task`, `entry`, `http`, `chat`.

---

### Задача 1. Виды объектов и слова запроса

**Файлы:** создать `src/shared/things/{thing,things,matchWords}.ts`, `src/shared/things/{note,board,task,entry,http,chat}/thing.ts`; изменить `src/shared/notebook/graph.ts`; тесты `tests/shared/things.test.ts`, `tests/shared/matchWords.test.ts`.

**Отдаёт:**

```ts
/** id: `<kind>:<key>` */
export type ThingId = string
export interface ThingKind {
  order: number; title: string; many: string; icon: string
  /** What it is, for the AI. */
  about: string
  /** The graph's node such a thing is (edges to that node lead to it). */
  node(key: string): { kind: GraphNodeKind; name: string }
}
export interface Thing { id: ThingId; title: string; words: string; at: number; edges: GraphEdge[] }
export const THING_KINDS: ReadonlyArray<ThingKind & { id: string }>
export const thingKind: (id: string) => ThingKind & { id: string }   // throws when none
export const thingId: (kind: string, key: string) => ThingId
export const splitThingId: (id: ThingId) => { kind: string; key: string }

// matchWords.ts
export const normal: (s: string) => string                 // lower case, ё → е
export const queryStems: (q: string) => string[]           // the stem rule of kbQuery, exported from there
export const otherLayout: (q: string) => string | undefined // «ntvf» → «тема», «реез» → «http»
export const matchWeight: (title: string, words: string, stems: readonly string[], q: string) => number
```

`GRAPH_NODE_KINDS` дополняется: `feature` («функция»), `emoji` («эмодзи»), `http` («HTTP-запрос»), `chat` («чат»), `task` не добавляется — задача это узел `jira`. Веса в `NODE_KIND`: `feature` 0, `emoji` 0, `http` 2, `chat` 2. `VIEW_KINDS` не меняется.

Узлы: `task:ABC-12` → `jira / ABC-12`; `entry:<день>/<id>` → `event / <id>`; `http:<id>` → `http / <id>`; `chat:<id>` → `chat / <id>`; `note:<путь>` и `board:<путь>` → `note / <путь в нижнем регистре без .md>`.

- [ ] Тесты:
  - `things`: виды — ровно папки `src/shared/things/*/`; `order` не повторяется; `about` длиннее 10 знаков; `thingKind('нет')` бросает; `splitThingId('entry:2026-01-02/a1')` → `{ kind: 'entry', key: '2026-01-02/a1' }`; ключ с двоеточием сохраняется целиком.
  - `matchWords`: `normal('Тёмная') === 'темная'`; `otherLayout('ntvf') === 'тема'`; `otherLayout('реез') === 'http'`; `otherLayout('123') === undefined`; вес: слово целиком > начало названия > начало слова > часть слова > 0; часть слова считается от 3 букв; запрос из двух слов требует оба.
- [ ] Убедиться, что падают; написать код; тесты и типы проходят.

### Задача 2. Связи заметок: маска, блоки, эмодзи, чаты

**Файлы:** изменить `src/notebook/domain/graph/docGraph.ts`, `src/notebook/domain/graph/related.ts`, `src/main/vault/vaultGraph.ts`; создать `src/main/vault/graphDb.ts` (вынести `SCHEMA`, открытие и создание таблиц из `graphStore.ts`), изменить `graphStore.ts`; тесты — дополнить `tests/notebook/noteGraph.test.ts`, `tests/main/vaultGraph.test.ts`.

**Берёт:** `findBlocks` (`notebook/domain/findBlocks.ts`; находит и блоки без ограды — таблицы, циклы), `maskPrivateBlocks` (`shared/notebook/kbChunks.ts`), `EMOJI_IN` (`shared/emoji.ts`), `parseChatLink`.

**Отдаёт:** `openGraphDb(file: string): DatabaseSync`; `GraphStore` принимает файл, как сейчас, и отдаёт `readonly things: ThingStore` с задачи 3. `SCHEMA = 6`.

Новые связи заметки: `{ type: 'has', kind: 'feature', name: 'block:<вид>' }` для каждого вида блока; `{ type: 'has', kind: 'emoji', name: '😀' }` и одна `{ type: 'has', kind: 'feature', name: 'command:emoji' }`; `{ type: 'links', kind: 'chat', name: '<id>' }` для `qvarch://chat/<id>` в тексте и в свойствах.

- [ ] Тесты:
  - блок `sql hide` с `select * from secret_table`: связи с `secret_table` нет, связь `block:sql` есть; строки остальных связей не сместились;
  - адрес из блока `http hide=…` не попадает ни в `endpoint`, ни в `host`;
  - два одинаковых эмодзи — одна связь; эмодзи внутри блока кода не считается;
  - ссылка на чат в свойствах даёт связь `chat`;
  - `relatedNotes`: общие `feature` и `emoji` (вес 0) не дают ни строки, ни причины;
  - файл `graph.db` с `user_version = 5` и строкой `secret_table` в `edges` после открытия пуст.
- [ ] Код: `docGraph(maskPrivateBlocks(text))` в `VaultGraph.index`; `relatedNotes` пропускает вес 0. Прежние тесты графа проходят без правок ожиданий, кроме полного списка связей там, где он сравнивается целиком.

### Задача 3. Хранилище объектов и замер скорости

**Файлы:** создать `src/main/things/thingStore.ts`; изменить `graphDb.ts`; тесты `tests/main/thingStore.test.ts`, `tests/main/thingSpeed.test.ts`.

Таблицы: `things(id PRIMARY KEY, kind, title, search, words, at, batch)`, `ties(id, type, kind, name, label, line)` с индексами по `id` и `(kind, name)`, `batches(kind, batch, hash, PRIMARY KEY(kind, batch))`. `search` — `normal(title + ' ' + words)`.

**Отдаёт:**

```ts
class ThingStore {
  constructor(db: DatabaseSync)
  /** A batch's things put anew; the same as before (its hash) — nothing written: false. */
  putBatch(kind: string, batch: string, things: readonly Thing[]): boolean
  batchesOf(kind: string): string[]
  dropBatch(kind: string, batch: string): void
  get(ids: readonly ThingId[]): ThingRow[]
  /** Every stem in `search`; the newest first. */
  match(stems: readonly string[], kinds: readonly string[] | undefined, limit: number): ThingRow[]
  edgesOf(id: ThingId): GraphEdge[]
  /** Who has an edge to the node; at most `limit`. */
  holders(kind: GraphNodeKind, name: string, limit: number): Array<{ id: ThingId; edge: GraphEdge }>
  /** How many have it. */
  degree(kind: GraphNodeKind, name: string): number
}
type ThingRow = Omit<Thing, 'edges'> & { kind: string }
```

- [ ] Тесты: та же партия дважды — второй раз `false`; партия без одного объекта — его строк и связей нет; объекты других партий не тронуты; `%` и `_` в запросе — обычные знаки; `match(['темн'])` находит «Тёмная».
- [ ] Замер `thingSpeed`: 5 000 заметок по 2 КБ (`GraphStore.put`), 50 000 объектов по 3 связи, одной транзакцией. Лучшее из пяти: `match` < 50 мс, `holders` + `degree` на 20 узлов < 50 мс, `kbSearch` < 200 мс. Весь тест — до минуты.
- [ ] **Остановка:** `match` не укладывается — заменить поиск по `search` на FTS5 с `prefix='2 3'` и повторить. Не укладывается `kbSearch` — записать число и сказать владельцу до задачи 4.

### Задача 4. Источники и фоновое обновление

**Файлы:** создать `src/main/things/{thingSource,sources,thingIndexer}.ts`, `src/main/things/{task,entry,http,chat}.ts`; изменить `src/main/store.ts`, `src/main/jira/jira.ts`, `src/main/http.ts`, `src/main/ipc/toolsIpc.ts`, `src/main/ipc/integrationsIpc.ts`, `src/main/app/appContext.ts`; тесты `tests/main/thingSources.test.ts`, `tests/main/thingIndexer.test.ts`.

**Отдаёт:**

```ts
export interface ThingSource {
  batches(app: ThingHost): string[]
  read(app: ThingHost, batch: string): Thing[]
  /** Calls `changed` with a batch changed. */
  watch(app: ThingHost, changed: (batch: string) => void): void
}
export type ThingHost = Pick<AppContext, 'store' | 'jira' | 'http' | 'chats'>
class ThingIndexer {
  constructor(store: () => ThingStore, sources: Readonly<Record<string, ThingSource>>, host: ThingHost)
  start(): void
  /** What waits is indexed now (a search is never behind). */
  flush(): void
  close(): void
}
```

Новое в сервисах: `Store.onTasks(cb: () => void)` (зовётся из `putTask`), `Jira.onIssues(cb)` и `Jira.all(): JiraIssue[]` (задачи и родители из кэша), `HttpClient.onSaved(cb: (doc: HttpDoc) => void)`, `AppContext.http`, `AppContext.chats: { list(): Array<{ id; title; at }>; onChange(cb) }` — чаты сервера из `ChatCache` и местные из `LocalChats`, без веток комментариев (`isComment`).

| Вид | Партия | Название и слова | Связи |
|---|---|---|---|
| `entry` | день; читать `store.peek` | `label`; описание | `task.key` → `jira`; адреса описания (`urlsIn`) → `endpoint`, `host` |
| `task` | `own`, `jira` | `KEY название`; проект, статус, метки | родитель → `jira`; ссылки описания |
| `http` | `all` | название папки / запроса; метод и путь | `endpointOf(url, method)` → `endpoint`, `host`; `pre.requests` → `http`; папка → `http` |
| `chat` | `all` | название | нет: связь идёт от заметки |

Заметки и доски в `things` не пишутся: их связи уже в `edges`, названия — в списке файлов.

- [ ] Тесты источников: `POST https://example.com/export?token=secret` в запросе — связь `/export`, слова `secret` нет ни в одном поле объекта; то же для заголовков, тела и переменных; встреча Outlook даёт объект; ветка комментариев — нет; своя задача `Q-7` и Jira `ABC-12` — оба вида `task`.
- [ ] Тесты индексатора (подставные источники и время): изменение дня после `flush()` видно; блок, перенесённый на другой день, — только на новом; исчезнувшая партия удалена при запуске; источник, бросивший ошибку, оставляет прежние строки, остальные обновляются; правка, пришедшая во время сверки, не теряется.
- [ ] Код: очередь — нынешний `ReindexQueue` с ключом `<вид> <партия>`, порции — `SLICE` и `pauseAfter`, первая сверка через 5 с после запуска. Сборщик источников — `import.meta.glob` по `./*.ts` с `import: 'source'`; `thingSources.test.ts` проверяет, что у каждого вида, кроме `note` и `board`, есть источник и наоборот.

### Задача 5. Поиск и связи по всему

**Файлы:** создать `src/shared/things/walk.ts`, `src/main/things/appGraph.ts`; изменить `src/main/vault/vaultGraph.ts`, `src/main/vault.ts`, `src/main/index.ts`; тесты `tests/shared/thingWalk.test.ts`, `tests/main/appGraph.test.ts`.

**Отдаёт (`thing.ts`):**

```ts
export interface FindAsk {
  query: string
  /** Only what is tied to every one of these: a thing's id, `feature:block:http`; or of a kind — `kind:note`. */
  within?: readonly string[]
  /** 5 a kind by default, 20 at most. */
  limit?: number
  /** A profile's folders: notes and boards of these only, no other kinds. */
  folders?: readonly string[]
}
export interface ThingHit { id: ThingId; kind: string; title: string; at?: number; snippet?: string; ref?: string }
export interface ThingTie { hit: ThingHit; /** «через заметку „Экспорт“», «общий адрес /export». */ why: string; score: number }
export interface FindResult { groups: Array<{ kind: string; hits: ThingHit[]; more: number }>; related: { of: ThingHit; ties: ThingTie[] } | undefined }

class AppGraph { find(ask: FindAsk): FindResult; related(id: ThingId, folders?: readonly string[]): ThingTie[] }
```

Правила обхода (`walk.ts`, база подставляется функциями):

- шаг: объект → узел → другой объект с тем же узлом, или узел, которым объект сам является;
- глубина 2; вес шага — `NODE_KIND.weight / log2(1 + degree)`, прямая ссылка — 3; второй шаг умножается на 0,5; вес 0 не проходится;
- узел, который есть больше чем у 50 объектов, дальше не ведёт;
- не больше 40 связанных, сильнейшие первыми; у объекта остаётся лучшая причина;
- `within` — только один шаг; узлы `feature` здесь разрешены.

Порядок групп — по лучшему весу `matchWeight`, при равенстве — `order` вида. Заметка находится по имени и по тексту (`kbSearch`), один раз, со ссылкой `kbRef`. Ключ задачи целиком (`ABC-12`) всегда первый. Ничего не нашлось — запрос повторяется в другой раскладке. `related` считается для первого результата, если он один или совпал словом целиком.

Ссылки `[[…]]` разрешаются через индекс имён на один запрос (`Map` имя → путь), не через `resolveWiki` на каждую связь.

- [ ] Тест обхода: цепочка `task → note → http` через `/export` находит запрос с причиной «через заметку „Экспорт“»; узел с 51 держателем не проходится; петля не зацикливает; закрытый объект не показан и не служит путём.
- [ ] Тесты `AppGraph` на настоящем `graph.db` во временной папке:
  - `ABC-12` → первой группой задача; в `related` заметка, блок времени и `POST /export`;
  - `within: ['task:ABC-12', 'kind:note', 'feature:block:http']` с пустым `query` → только заметка с HTTP-блоком;
  - `folders: ['Работа']` → ни задач, ни запросов, ни заметок других папок, в том числе в причинах;
  - `ntvf` находит заметку «Тема встречи»; `темная` находит «Тёмная»;
  - заметка переименована — связи под новым путём; удалена — её нет;
  - только что сохранённая заметка и блок времени находятся сразу.
- [ ] Код; `AppContext.graph: AppGraph` создаётся в `index.ts` после `registerIpc`, закрывается вместе с хранилищем.

### Задача 6. `app_find` для ИИ

**Файлы:** создать `src/main/tools/searchTools.ts`, `src/shared/things/findText.ts`; изменить `src/main/mcpTools.ts` (`ToolCtx.find: (a: FindAsk) => FindResult`), `src/main/ipc/mcpIpc.ts`, `src/main/agent/agentRunner.ts`; тесты `tests/main/searchTools.test.ts`, `tests/shared/findText.test.ts`.

- `toolModule`: `area: 'core'`, `about: 'поиск по всему приложению и связям'`. Инструмент: `access: 'run'` (только ходы владельца), `risk: 'read'`, `atHand: true`.
- Описание через `toolDoc`: «Найти по всему приложению: заметки, доски, задачи, блоки времени, HTTP-запросы, чаты — и что с найденным связано»; когда — «неизвестно, где лежит нужное, или нужны связи»; не для — «чтение заметки по ссылке — kb_read»; ответ — «группы с id и началом содержимого, связи с причинами; ничего не запускает и не открывает».
- Параметры: `query`, `within` (массив, вид каждого значения назван в описании), `limit`. Пустые `query` и `within` вместе — ошибка «Нужен query или within».
- Внутренний ИИ: `find` получает `folders` профиля в `agentRunner`, рядом с подменой `ui`. Внешний MCP — без `folders`.

`findText(r: FindResult): string`:

```
Задачи:
- task:ABC-12 · ABC-12 Экспорт отчёта
Заметки (ещё 3):
- note:Работа/Экспорт.md · Экспорт · Работа/Экспорт.md#L10-L24 · начало текста…

Связано с ABC-12 Экспорт отчёта:
- http:r1 · POST /export — через заметку «Экспорт»
```

- [ ] Тесты: текст ответа — как выше, дословно; пусто — «Ничего не найдено — попробуй другие слова»; чужой ход (`caller` не владелец) инструмента не получает; профиль с папкой `Работа` не получает задач; ход без папок получает всё; скрытое значение заметки в ответе замаскировано.
- [ ] Прежние стражи `tests/main/toolModules.test.ts`, `tests/agent/tool*.test.ts` проходят.

### Задача 7. Правила, проверка, сборка

- [ ] `.claude/rules/modules.md`: строка таблицы «Вид данных в общем поиске» — `shared/things/<вид>/thing.ts` + `main/things/<вид>.ts`, сборщики `things.ts` и `sources.ts`, страж `tests/shared/things.test.ts` и `tests/main/thingSources.test.ts`. `.claude/rules/contexts.md`: пункт «общий поиск и граф» — где что лежит и что в индекс не попадает.
- [ ] Одновременно: `npm run typecheck` и `npx vitest run`. Оба без ошибок; вывод падений привести владельцу.
- [ ] `package.json`: версия `0.490.0` (или следующая свободная), затем `npm run dist`. Назвать файл `dist\Qvarch Assistant 0.490.0 portable.exe`; старые сборки не удалять, приложение не запускать.
- [ ] Владельцу для проверки в чате с ИИ: «найди всё, что связано с <ключ задачи>», «какие заметки с HTTP-запросами есть по этой задаче».

## Не входит

Связь своей задачи с днём, из заметки которого она сделана: дня как объекта в графе пока нет, он появится вместе с переходом «открыть день» на этапе 2.

Строка в шапке, `words` функций, живой поиск Jira и истории браузера, действия, `app_do`, настройки как данные — этапы 2–4 дизайна.
