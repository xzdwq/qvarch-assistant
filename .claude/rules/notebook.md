---
paths:
  - "src/notebook/**"
  - "src/renderer/src/app/notebook/**"
  - "src/renderer/src/components/MdEditor.vue"
  - "src/main/vault.ts"
  - "src/main/vault/**"
  - "tests/notebook/**"
---

# Блокнот: где что (`src/notebook`, алиас `@nb`)

- `domain/` — чистый TS: строка ограды (`blockInfo`, `fence`), значения и шаблоны (`values`), циклы (`loop`), поиск блоков по реестру (`findBlocks`, `noteBlocks`), факты заметки.
- `blocks/<kind>/` — один тип блока, вся его суть в одной папке:
  - `spec.ts` (`export const spec`) — распознавание в Markdown, название, иконка, высота, команды «@» (у каждой своё место `order` и группа меню компонентов `group`); обязательное поле `ai` — что знает о блоке ИИ: `{ guide }` (как писать; длинный текст — в `ai.ts` рядом), `{ sample: true }` (хватает образца команды «@») или `{ none: 'почему' }`. Из него собираются `note_components` и `qvarch_guide`;
  - `model.ts` — разбор и запись (чистые операции блока тоже здесь — их видят тесты);
  - `run.ts` (`export const runner`) — исполнитель (только у запускаемых);
  - `view.ts` (`export const view`) — компонент и его props;
  - `Block*.vue` (+ части и composables рядом).

  Сборщики находят папки через `import.meta.glob`: `blocks/specs.ts` (общий, его использует и main), `engine/runners.ts`, `ui/blockViews.ts`. Списка видов нет: вид — имя папки, `BLOCK_KINDS` / `RUNNABLE_KINDS` выводятся из найденных `spec` (запускается — `spec.runnable`). `BlockKind` — строка; `RunnableKind` — строка с меткой, её дают только `isRunnableKind` / `runnableKind(…)`; цикл среди `RunItem` отличает `isLoopItem`. Папки, `spec`, `run.ts` и `view.ts` сверяет `tests/notebook/blockModules.test.ts`. Новый блок = одна папка, больше ничего.
- `engine/` — выполнение: `RunEnv` → `NoteEnv` / `PassEnv` (значения, публикация, хранение результатов, id остановки), хранилище результатов, циклы, «Выполнить всё», отчёты. Вход для renderer — `@nb/engine`; вызовы main — через `runApi()`, в тестах — заглушка `setRunApi`.
- **Запуск по значению** (`on=имя` у блока) — `engine/reactions.ts`: каждое новое значение, данное запуском (`RunEnv.told`), — волна по блокам, которые его ждут; очередь одна на заметку, у волны свои значения, блок в ней — не больше раза. «Выполнить всё» эти блоки пропускает (`runItemsIn`) и ждёт волны. Поток HTTP-блока сообщает о каждом сообщении — `blocks/http/liveAnswer.ts`. `limited` у исполнителя — остановить некому (прогон, ИИ, расписание, волна): поток слушается только до предела.
- `commands/` — меню «@»: поиск, подменю, группы меню компонентов (`commandGroups.ts`). Команды блоков — в их `spec.ts`; команды без блока (эмодзи, чек-лист, код, разделитель, дата, свойства) — модули `commands/general/<id>.ts` (`export const command`, обязательное `ai`), собирает `generalCommands.ts`. Порядок меню — `order` в самой команде, ручного списка нет. Команда возвращает эффект (`CommandEffect`), выполняет его редактор.
- `ui/` — `NoteBlockHost`, `useBlockRun`, `useFenceSource`, `RunHead` / `RunView` / `LoopOut`.
- `screen/` — экран заметок: части `NotebookView` (дерево, поиск, панели и вкладки, тело заметки) и их composables; общее состояние — `notebookScreen.ts` (provide/inject).
- `workspace/` — состояние блокнота в renderer: документы и автосохранение, медиа, раскладка панелей, синхронизация с диском (`lib/notebook.ts` только переадресует).
- `editor/` — расширения CodeMirror (`livePreview`, `components`, `loopBands`, `commandMenu`, `dragDrop`, `valueChips`…). `MdEditor.vue` их только собирает. Путь заметки и события расширения получают через фасет `editorHost`, не из props. Цвета подсветки — `styles/colors/notebook.css` (`--syntax-*`, `--editor-*`).
- Таблица — одно ядро (модель, выделение, буфер обмена, экспорт: `lib/grid.ts`, `shared/gridRange.ts`); его используют таблица заметки, результат SQL и вывод цикла.
- **Таблица заметки** (`blocks/table/`): группы столбцов — `modelGroups.ts` (шапка в Markdown остаётся одной строкой, группы — в комментарии настроек), перестановка — `modelMove.ts` (объединённое переезжает целиком, порядок, который его рвёт, не предлагается), даты строк — `modelStamps.ts` (ведутся всегда, даже без столбцов: `stamps=` / `keys=` в комментарии, `modelStampsMd.ts`; операция со строками двигает и `rowStamps`; **любая запись в ячейку — через `writeCell`**, замена всех строк — через `keepingStamps`), доски — `modelBoards.ts` (одно описание для экрана): по столбцам таблицы — `modelColumnBoard.ts`, по значениям столбца — `modelBoard.ts`; вид не меняет ни ячеек, ни типов столбцов. Перетаскивание (`useColumnDrag`, `useBoardDrag`) показывает итог переноса до отпускания, движение — `lib/flip.ts`, жест — `lib/pointerDrag.ts`; нативного drag-and-drop там нет.
- **Высота вывода блока** — `ui/ResizableOutput.vue` (`h=` в строке ограды): внутри части говорят `max-height: var(--out-h, …)`.
- **Скрытый столбец таблицы** (`hide=` в комментарии настроек) — точки на экране и маска для ИИ: текст заметки — `shared/notebook/hiddenColumns.ts`, значения — `noteMaskers` (`engine/hiddenValues.ts`). Новое место, где значения заметки уходят к ИИ, — только через них.
- **Число из ячейки** — только `cellNumber` (`shared/notebook/cellNumber.ts`: валюты из справочника, тысячи, обе запятые, проценты). Свои разборы в блоках запрещены — это проверяет `tests/notebook/appRules.test.ts`.
- **График не теряет рядов:** каждый тип рисует все ряды (несколько кругов, воронок, столбики водопада рядом). Это проверяет `tests/notebook/chartStats.test.ts`: изменили последний ряд — рисунок обязан измениться.
- **Текстовые поля блоков** (ячейка таблицы) принимают текстовые компоненты панели через `editor/fieldInsert.ts` + `useFieldCommands`. Поле, которое существует только пока в фокусе, на blur проверяет `isFieldHeld`.
- Хранилище в main — `main/vault.ts` (класс `Vault`) + `main/vault/` (файлы, метаданные, запуски, медиа, пакеты, наблюдение, поиск).
- **Сейф** (документы под ПИН) — не заметки: лежат в `data/safe` вне хранилища, `main/safe/` (шифрование, ключи), вызовы — `main/ipc/safeIpc.ts`, состояние окна — `workspace/safeDocs.ts`, экран — `screen/safe/`, вкладка — вид `safe` в `viewTabs.ts`. Ни дерево, ни `docs`, ни поиск, граф, ИИ, расширения и журналы их не видят — новые механизмы заметок к ним не подключать. Путь документа — `safePath` (`shared/safe/safePath.ts`). Редактор тот же (`MdEditor safe`), но без ссылок и поиска по заметкам (`editor/privateText.ts`); какие компоненты в нём есть — поле `safe: true` в `spec` блока или в команде. Картинки и результаты запусков хранит сейф (зашифрованными), в файлы хранилища они не попадают. ПИН — общий для сейфа или свой у документа; запасного кода нет.
- Слои проверяет `tests/notebook/blockRegistry.test.ts`: чистые модули импортируют только относительно и без Vue-компонентов.
