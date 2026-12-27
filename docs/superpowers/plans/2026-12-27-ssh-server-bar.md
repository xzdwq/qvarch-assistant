# Строка состояния сервера: план

**Цель:** показатели сервера SSH в шапке терминала, подробности по клику.
**Дизайн:** [2026-12-27-ssh-server-bar-design.md](../specs/2026-12-27-ssh-server-bar-design.md)
**Ограничения:** без коммитов; приложение не запускать; файлы до ~400 строк; `shared` — чистый TS; меню и всплывающие окна — `<Popover>`.

## Проверить особо

1. Скрипт уходит в любую оболочку входа (fish, csh): внутри него нет `'`, `\`, `!`.
2. Кусок вывода рвётся посреди строки или буквы.
3. Старое ядро без `MemAvailable`.
4. Образы snap (100 %, только чтение) и повторные монтирования не попадают в диски.
5. Соединения нет — мониторинг его не создаёт.

## Задачи

- [ ] **1. Замеры** — `src/shared/ssh/serverStats.ts`: `ServerStats`, `STATS_COMMAND`, `StatsReader.feed(chunk)`, `parseDisks`; `tests/ssh/serverStats.test.ts` (пункты 1–4).
- [ ] **2. Подробности** — `src/shared/ssh/serverMetrics.ts`: таблица `SERVER_METRICS` (id → название, команда, разбор в `MetricDetail`), `isServerMetric`; `tests/ssh/serverMetrics.test.ts`.
- [ ] **3. Main** — `SshConnections.execThere(id, command)` (только живое соединение), `main/ssh/execText.ts` (вынесено из `remoteProps.ts`), `main/ssh/serverMonitor.ts` (`watch(id?)`), методы `watchStats` / `statsDetail` и событие `stats`; `tests/ssh/serverMonitor.test.ts` (пункт 5).
- [ ] **4. Окно** — `lib/serverStats.ts`, `app/terminal/ServerBar.vue`, `ServerBarTip.vue`; вставка в `TermDockHead.vue` и `TerminalView.vue`, кнопка в `TermPanes.vue`, иконки, справка.
- [ ] **5. Проверка** — typecheck, vitest, скрипт на настоящем Linux, скрытое окно, версия, сборка.
