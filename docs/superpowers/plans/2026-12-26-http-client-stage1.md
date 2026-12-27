# HTTP-клиент, этап 1: план

**Цель:** окружения, наследование от папки, OAuth 2.0 / Keycloak, шифрование авторизации, импорт cURL, распознавание Swagger и Scalar.

**Дизайн:** [2026-12-26-http-client-design.md](../specs/2026-12-26-http-client-design.md)

**Исполнение:** в текущей сессии, без коммитов и веток. Каждая задача: тест → код → тест проходит.

## Общие ограничения

- Чистая логика — `src/shared`, импорты относительные; файл до ~400 строк.
- Наборы значений — `as const`, поведение — таблицей по виду, без цепочек `if` по типу.
- Меню — только `<Popover>`; заголовки в одну строку; без названий проектов и стендов.
- Приложение не запускать. В конце — `typecheck`, `vitest`, версия, `dist`.

## Пограничные случаи

| Случай | Что должно быть |
|---|---|
| Окружение переключили во время цепочки | Цепочка и её записи остаются в исходном |
| Окружение удалили во время прогона | Его значения никуда не пишутся |
| Токен не расшифровался | Поле пустое, зашифрованное значение цело до ввода нового |
| Пять запросов разом без токена | Одно получение токена, остальные ждут |
| Сеть упала при обновлении токена | Ошибка, токен обновления не потерян |
| Вход через браузер нужен цепочке, ИИ или заметке | Понятная ошибка, окно не появляется |
| Адрес Keycloak скопирован вместе с `/realms/…` | Адрес и realm разбираются сами |
| cURL вставлен в заполненный запрос | Создаётся новый, прежний не меняется |
| cURL из DevTools для cmd (`^"`) | Разбирается так же, как bash |
| Scalar загружен модулем, в `window` пусто | Описание находится по загруженным ресурсам |
| Просмотрщик в iframe другого сайта | Адреса считаются от адреса этого iframe |

## Задачи

### 1. Модель: авторизация, окружения, наследование

- `src/shared/httpAuth.ts` — `HTTP_AUTH_TYPES = ['inherit','none','bearer','basic','apikey','oauth2']`, `HttpAuth`, `newAuth(type)`, таблица `HTTP_AUTH` (`label`, `headers(a, vars)`, `params(a, vars)`), `authSecrets` — какие поля секретны.
- `src/shared/httpEnv.ts` — `docVarMap(doc, envId?)`, `takeDocVars(doc, envId, changed): boolean`.
- `src/shared/httpInherit.ts` — `foldersOf(items, id): HttpFolder[]` (от внешней к ближней), `inheritedAuth(folders)`, `effectiveRequest(req, folders)`, `scriptsOf(req, folders)`.
- Тест `tests/integrations/httpInherit.test.ts`.

### 2. Секреты на диске

- `src/main/http/httpSecrets.ts` — `sealDoc`, `openDoc`.
- Открытые секреты из старого файла шифруются при первом чтении.
- Тест `tests/main/httpSecrets.test.ts`: в файле нет токена; нерасшифрованное сохраняется.

### 3. OAuth 2.0 / Keycloak

- `src/shared/httpOauth.ts` — настройки, `discoveryUrl`, `tokenForm`, `authorizeUrl`, `readCallback`, `readToken`, `tokenIdentity`.
- `src/main/http/httpTokens.ts` — `HttpTokens`: `get`, `state`, `forget`; одно получение на ключ.
- `src/main/http/oauthWindow.ts` — окно входа, показывается, только если вход не прошёл сам.
- Тесты `tests/integrations/httpOauth.test.ts`, `tests/main/httpTokens.test.ts`.

### 4. Выполнение

- `src/main/http.ts`: наследование, скрипты папок, токен, окружение прогона; `HttpRunResult.env`.
- Тест `tests/main/httpInheritRun.test.ts`.

### 5. Импорт cURL

- `src/shared/httpCurl.ts` — `isCurl(text)`, `parseCurl(text): { request, notes }`.
- Тест `tests/shared/httpCurl.test.ts`.

### 6. Swagger и Scalar

- `src/main/browser/apiDocs/` — правила просмотрщиков, осмотр страницы, автоматическое распознавание; `swaggerFind` берёт найденное оттуда.
- `BrowserTab.apiDocs` — что распознано; значок в браузере.
- Тест `tests/browser/apiDocs.test.ts`: правила выполняются в подставной странице.

### 7. Интерфейс

- Выбор окружения, меню «+», панель переменных, вкладки папки, вкладка авторизации, подпись унаследованного.
- Подсказки переменных: `HttpVarSuggest.vue` (поля), `varCompletion.ts` (тело и скрипты).
- Инструменты ИИ: виды авторизации, окружения в списке. Справка раздела.

### 8. Сборка

- `typecheck`, `vitest`, версия `0.469.0`, `dist`.
