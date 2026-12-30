# Строка поиска в шапке — план этапа 2

> **Исполнителю:** выполнять по задачам навыком superpowers:executing-plans. Шаги отмечаются `- [ ]`.

**Цель:** одна строка по центру шапки находит функции приложения и все его данные, открывает их и сужает поиск цепочкой меток.

**Устройство:** функции берутся из существующих модулей (поле `words` обязательно), собираются по видам в `app/search/features/<вид>/kind.ts` и ищутся вместе с данными одним `AppGraph.find`. Окно спрашивает его через IPC, показывает строки и открывает выбранное: функция — `features/<вид>/view.ts`, объект — `things/<вид>.ts`.

**Технологии:** TypeScript, Vue 3, vitest. Новых зависимостей нет.

**Дизайн:** [2026-12-29-search-graph-and-actions-design.md](../specs/2026-12-29-search-graph-and-actions-design.md), раздел «Этапы», пункт 2. Дополнение владельца от 2026-12-29:

- строка по центру шапки окна; сначала узкая, по нажатию шире, при вводе растёт вместе с текстом, но всегда помещается в шапку;
- кнопки «Обновить», «Настройки» и все пункты «Ещё» — одна кнопка с выпадающим списком.

## Общие ограничения

- Никаких команд git, меняющих состояние. Приложение не запускать. Код — только через Edit/Write или скриптом, записанным через Write.
- Файл до ~400 строк; комментарии короткие, на английском; тексты для человека и ИИ — на русском.
- Нет `if / else if` по виду; нет ручных списков; входные файлы модулей — чистый TypeScript с относительными импортами.
- Меню — на `usePopover`; стили — `tw:`, цвета — только переменные; заголовок в одну строку, перенос запрещён.
- Без названий локальных проектов: `ABC-12`, `example.com`.

## Что может сломаться у человека

1. **Места в шапке нет** (много разделов, диктовка идёт): строка сжимается до иконки, раскрытая прячет часть разделов, а не кнопки окна (задача 5).
2. **Быстрый ввод:** ответ на прошлый запрос приходит позже нового. Показывается только ответ на последний (задача 4).
3. **Объект удалён** между поиском и нажатием, метка или недавнее ведёт на удалённое: «уже нет», без ошибки (задачи 3, 4).
4. **Клавиша нажата на странице браузера или в терминале:** страница её не видит, печать не открывается, `Esc` возвращает фокус туда, где он был (задача 6).
5. **Точно названный объект проигрывает функции**, совпавшей началом слова («План» — «Планшет»): объект выше (задача 2).

## Задачи

### Задача 1. Слова функций

**Файлы:** `shared/agent/featureAi.ts`, все `section.ts`, `tool.ts`, `panel.ts`, `page.ts`, `tab.ts`, HTTP `spec.ts`, `BlockSpec`, `NoteCommand` (`keys` → `words`), `ThingKind`; тест `tests/shared/appFeatures.test.ts`.

- `Feature` = `FeaturePart` (`label`, `ai`, `parts?`) + `words: readonly string[]` (обязательно) + `relates?: readonly string[]`. Части панели (`INSPECT_MENU`, `COPY_INFO`, `HIDE_INFO`) — `FeaturePart`: они не функции со своим id.
- `BlockSpec.words?` — у блока без команд; иначе слова всех его команд.
- `ThingKind.words`, `ThingKind.home?: string` — функция, в которой такие объекты живут.

### Задача 2. Граф функций и поиск по нему

**Файлы:** `src/shared/things/feature.ts`, `src/renderer/src/app/search/features/{featureKind,appFeatures}.ts`, `features/<вид>/kind.ts`, `src/main/things/{appGraph,scope}.ts`, `src/main/things/featureGraph.ts`, `shared/things/findText.ts`, `searchTools.ts`; тесты `tests/shared/appFeatures.test.ts`, `tests/main/featureGraph.test.ts`.

```ts
export const FEATURE_WAYS = ['window', 'notes', 'things'] as const
export interface FeatureKind { order: number; title: string; home?: string; way: FeatureWay; features(): readonly FeatureSaid[] }
export interface AppFeature { id: string; kind: string; title: string; hint: string; icon: string; words: readonly string[]; relates: readonly string[]; home?: string; way: FeatureWay }
export interface FeatureHit { id: string; title: string; hint: string; icon: string; place: string; way: FeatureWay; uses?: number }
```

Виды: `section`, `tool`, `panel`, `setting`, `work`, `term`, `httpPart` — открываются в окне (`window`); `block`, `command` — через заметки, где они есть (`notes`), без таких заметок не показываются; `kind` — вид объектов (`things`).

- [ ] Тесты: id не повторяются и не совпадают с видами объектов и узлов графа; у каждой функции есть слова; `relates` и `home` ведут к существующему; у вида `window` есть `view.ts`; каждая находится по каждому своему слову; запрос `http` даёт раздел и блок, заметки с блоком и запросы; `реез` — то же; точное название объекта выше частично совпавшей функции; метка `section:http` — запросы и заметки с блоком; метка `block:http` + `note` сужает; метка-заметка показывает её блоки; ИИ с папками видит функции, но не чужие заметки.

### Задача 3. IPC и недавнее

`appFind(ask): Promise<FindResult>`, `appKnown(ids): Promise<AppKnown>` (что из этого ещё есть), `onSearchKey`, `searchLeft()`; обработчики `src/main/ipc/searchIpc.ts`.

### Задача 4. Модель строки

`src/shared/search/`: `rows.ts` (строки из ответа, недавнего и живых источников; выбор по ключу строки, а не по номеру), `latest.ts` (показывается только ответ на последний вопрос), `line.ts` (ширина: узкая 180, открытая 440, предел 860), `recent.ts`. Тесты на каждую.

### Задача 5. Шапка

`App.vue` — сетка `minmax(max-content,1fr) minmax(28px,<ширина>) minmax(max-content,1fr)`: строка стоит по центру окна, пока есть место, и сжимается первой. `app/search/SearchLine.vue` (кнопка) + `SearchBox.vue` (поле и меню, загружается при первом открытии). `shell/AppMenu.vue` вместо `MoreMenu.vue`, кнопки настроек и обновления: настройки, обновить, остров, папка с данными, инструменты разработчика, инструкция, свойства, выход.

### Задача 6. Клавиша

`main/app/windowKeys.ts` — клавиши, которые слышны на любой странице окна раньше неё самой (из `dictationIpc.ts`); на нём диктовка и поиск. `ui.search.hotkey`, по умолчанию `Ctrl+Shift+KeyP`; поле — в «Интерфейсе».

### Задача 7. Правила, проверка, сборка

`.claude/rules/modules.md`, `contexts.md`; полный набор тестов двумя частями, проверки типов, проверка вида в скрытом профиле, ревью свежим агентом, `0.491.0`, `npm run dist`.
