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
- `commands/` — меню «@»: поиск, подменю, группы меню компонентов (`commandGroups.ts`). Команды блоков — в их `spec.ts`; команды без блока (эмодзи, чек-лист, код, разделитель, дата, свойства) — модули `commands/general/<id>.ts` (`export const command`, обязательное `ai`), собирает `generalCommands.ts`. Порядок меню — `order` в самой команде, ручного списка нет. Команда возвращает эффект (`CommandEffect`), выполняет его редактор.
- `ui/` — `NoteBlockHost`, `useBlockRun`, `useFenceSource`, `RunHead` / `RunView` / `LoopOut`.
- `screen/` — экран заметок: части `NotebookView` (дерево, поиск, панели и вкладки, тело заметки) и их composables; общее состояние — `notebookScreen.ts` (provide/inject).
- `workspace/` — состояние блокнота в renderer: документы и автосохранение, медиа, раскладка панелей, синхронизация с диском (`lib/notebook.ts` только переадресует).
- `editor/` — расширения CodeMirror (`livePreview`, `components`, `loopBands`, `commandMenu`, `dragDrop`, `valueChips`…). `MdEditor.vue` их только собирает. Путь заметки и события расширения получают через фасет `editorHost`, не из props. Цвета подсветки — `styles/colors/notebook.css` (`--syntax-*`, `--editor-*`).
- Таблица — одно ядро (модель, выделение, буфер обмена, экспорт: `lib/grid.ts`, `shared/gridRange.ts`); его используют таблица заметки, результат SQL и вывод цикла.
- **Число из ячейки** — только `cellNumber` (`shared/notebook/cellNumber.ts`: валюты из справочника, тысячи, обе запятые, проценты). Свои разборы в блоках запрещены — это проверяет `tests/notebook/appRules.test.ts`.
- **График не теряет рядов:** каждый тип рисует все ряды (несколько кругов, воронок, столбики водопада рядом). Это проверяет `tests/notebook/chartStats.test.ts`: изменили последний ряд — рисунок обязан измениться.
- **Текстовые поля блоков** (ячейка таблицы) принимают текстовые компоненты панели через `editor/fieldInsert.ts` + `useFieldCommands`. Поле, которое существует только пока в фокусе, на blur проверяет `isFieldHeld`.
- Хранилище в main — `main/vault.ts` (класс `Vault`) + `main/vault/` (файлы, метаданные, запуски, медиа, пакеты, наблюдение, поиск).
- Слои проверяет `tests/notebook/blockRegistry.test.ts`: чистые модули импортируют только относительно и без Vue-компонентов.
