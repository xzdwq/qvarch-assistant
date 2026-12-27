# Модули: всё, что есть в приложении, описывает себя само

Каждая возможность — модуль: папка или файл, где лежит всё о ней — название, подсказка, иконка, порядок, **описание для ИИ** и правила. Сборщик находит модули через `import.meta.glob`. Ручных списков, параллельных реестров и текстов «про всё сразу» нет. Если добавить модуль, он появится везде: в меню, у ИИ, в MCP. Если удалить, он исчезнет отовсюду. Описание без модуля или модуль без описания роняет тесты.

## Виды модулей

| Что | Модуль | Сборщик | Страж |
|---|---|---|---|
| Раздел окна | `renderer/src/app/<id>/section.ts` (`section`) + `view.ts` (`view`) | `app/sectionModules.ts`, `app/sectionViews.ts` | `tests/agent/appModules.test.ts` |
| Часть «Инструкции» раздела (меню «Ещё» в шапке; своих кнопок справки у разделов нет) | `app/<id>/guide.ts` (`guide`: `order`, главы) | `app/sectionGuides.ts` | типы |
| Инструмент «Инструментов» | `app/tools/<id>/tool.ts` (`tool`) + `view.ts` | `app/tools/benchTools.ts` | то же |
| Вкладка «Моей работы» | `app/work/tabs/<id>/tab.ts` (`tab`) + `view.ts` (`view` + `bind`) | `work/workTabs.ts`, `work/workTabViews.ts` | `tests/agent/appModules.test.ts` |
| Вкладка панели терминала | `app/terminal/sideTabs/<id>/tab.ts` (`tab`) + `view.ts` (`list`, `badge`) | `terminal/termSideTabs.ts`, `terminal/termSideTabViews.ts` | `tests/agent/appModules.test.ts` |
| Раздел настроек | `app/settings/pages/<id>/page.ts` (`page`) + `view.ts` (`view`: панели) | `settings/settingsPages.ts`, `settings/settingsPageViews.ts` | `tests/agent/appModules.test.ts` |
| Возможность раздела HTTP | `app/http/features/<id>/spec.ts` (`spec`: `order`, `about`, вкладки, `ai` — справка, инструменты, поля запроса и папки) + `view.ts` (`view`: экраны вкладок, кнопки, свой редактор тела `bodies`) + `ops.ts` (`ops`: что делают инструменты) + `agent.ts` (их чистая часть) | `app/http/httpFeatures.ts`, `httpFeatureViews.ts`, `httpFeatureOps.ts`; для ИИ — `app/http/agentTools.ts` | `tests/agent/httpFeatures.test.ts` |
| Панель браузера | `app/browser/panels/<id>/panel.ts` (`panel`) + `view.ts` | `panels/browserPanels.ts`, `panels/panelViews.ts` | то же |
| Блок заметки | `notebook/blocks/<kind>/spec.ts` (`spec`, обязательное `ai`, команды «@» с `order` и `group`) + `view.ts` (`view`) + `run.ts` (`runner`, у запускаемых) | `blocks/specs.ts`, `ui/blockViews.ts`, `engine/runners.ts`; для ИИ — `blocks/catalog.ts` | `tests/notebook/blockModules.test.ts` |
| Команда «@» без блока | `notebook/commands/general/<id>.ts` (`command`: `order`, `group`, обязательное `ai`) | `commands/generalCommands.ts`; для ИИ — `blocks/catalog.ts` | то же |
| Источник ссылок (группа выбора в списке) | `notebook/linkSources/<id>/source.ts` (`source`: название, иконка, `order`, вид ссылки `link` — его описание для ИИ в `LINK_GUIDE`) + `view.ts` (`view.find`) | `linkSources/linkSources.ts`, `linkSourceViews.ts` | `tests/notebook/linkSources.test.ts` |
| Область приложения для расширений (`ext.app.<id>`) | `shared/extensions/app/<id>.ts` (`area`: название, иконка, `about`, методы с примером вызова — это и справка для ИИ) + `main/extensions/app/<id>.ts` (`actions`: что они делают) | `extensions/appAreas.ts`, `main/extensions/appActions.ts` | `tests/extensions/appAreas.test.ts` |
| Инструменты ИИ (MCP) | `main/tools/*Tools.ts` (`toolModule`: область, `about`, инструменты, правила) | `main/mcpTools.ts` | `tests/main/toolModules.test.ts` |
| Часть контекста ИИ | `shared/agent/parts/*.ts` (`part`: тег, сторона, порядок, правила, `say`) | `shared/agent/spec/contextParts.ts` | `tests/agent/contextParts.test.ts` |

## Правила

- **Входной файл модуля** (`section.ts`, `tool.ts`, `panel.ts`, `spec.ts`) — чистый TypeScript. Импорты в нём только относительные: без `@/`, без Vue и без `.vue`. Этот файл читают окно, main (для описания ИИ) и тесты. Он подключён в `tsconfig.node.json`. Экран и всё, что нужно только окну, лежит рядом во `view.ts`.
- **id — имя папки, и только оно.** Никаких списков id отдельно от модулей — ни «контрактов», ни перечней в `shared`, ни литеральных типов-перечислений: какие модули есть, знает только сборщик (что он нашёл). Тип id — строка; проверка «есть такой» (`isAppSection`, `isPanelMode`, `isRunnableKind`) — по найденным модулям. Признак, который отличает модули (запускается, открывается первым, всегда под рукой у ИИ), — поле в самом модуле, а не список имён. Код, которому нужен конкретный модуль, берёт его по id через сборщик (`blockSpec('loop')`), и тот падает, если модуля нет. Страж проверяет папки против найденного, а не против списка.
- **Описание для ИИ обязательно** и задаётся типом поля. Варианты:
  - `{ tools: [...] }` — какими инструментами ИИ это делает;
  - `{ none: 'почему' }` — возможность есть только у человека;
  - `{ area }` или `{ features }` — для раздела.

  Названия инструментов сверяются с настоящими (`tests/agent/featureAi.test.ts`).
- **Правила для ИИ лежат у владельца.** Правила области — в её `toolModule`. Правила части контекста — в её `part`. Общие правила ответа — `TURN_RULES` (`shared/agent/spec/rules.ts`), туда не добавлять правила конкретной возможности.
- **Наборы вариантов внутри модуля** (отметки вкладок, способы заполнения) — `as const` массив рядом с типом `view`. Не используется `if` по id модуля.
- **Новая возможность = новая папка с входным файлом и `view.ts`.** Трогать сборщики, меню, тексты ИИ или другие файлы не нужно. Если для неё понадобилось дописать что-то в чужой список, механизм сломан: чинить механизм, а не дописывать.
