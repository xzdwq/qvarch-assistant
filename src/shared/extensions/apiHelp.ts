import { appHelp } from './appAreas'

/**
 * What an extension's scripts may use — the page script's `qa` and the background's `ext`: one text for the person
 * (the editor's help) and the agent (ext_get without an id).
 */

/** The page script's `qa`. */
export const EXT_API_PAGE = `// qa — связь скрипта страницы с его расширением
qa.send(msg)                      // в фон: ext.onMessage
qa.onMessage(msg => …)            // из фона: ext.tabs.send(tabId, msg)
await qa.ask(msg)                 // вопрос фону: ответ — что вернул ext.onAsk (ждёт сколько нужно, хоть окно)

// триггеры на сайте; каждый возвращает функцию отмены
qa.onOpen(url => …)               // страница открыта: сейчас и при каждой смене адреса без перезагрузки
qa.each(selector, el => …)        // каждый элемент один раз: и те, что есть, и те, что появятся
qa.watch(selector, el => el.dataset.state, (el, now, was) => …)   // значение элемента изменилось
qa.button(el, { text, title, place: 'inside' | 'start' | 'before' | 'after' }, async el => …)
// кнопка на самом сайте у элемента: ждёт обработчик и показывает «Готово» (или строку, что он вернул) либо «Ошибка»;
// сайт перерисовал элемент — кнопка вернётся. У каждой карточки: qa.each('.card', el => qa.button(el, …, …)).
// Данные элемента читай при нажатии: сайт может показать в том же элементе другую карточку

// кнопки в панели браузера
qa.ui.set(id, { icon, text, title, place: 'bar' | 'tab', active, order, value, step })
qa.ui.remove(id)                  // кнопки этой вкладки: живут, пока открыта страница
qa.ui.onClick(id, () => …)
qa.ui.onChange(id, value => …)    // кнопка с value (0–100: громкость, скорость…) —
                                  // колесо мыши над ней меняет value на step (по умолчанию 5);
                                  // полоска уровня под иконкой; применив, верни qa.ui.set(id, { value })
await qa.storage.get(key)         // данные расширения (общие с фоном)
await qa.storage.all()
qa.storage.set(key, value)        // undefined — удалить
// console и ошибки обработчиков — в консоль расширения (и в консоль страницы)
// иконки: play, pause, skipBack, skipForward, shuffle, heart, star,
// volume, volumeOff, refresh, zap, check, x, plus, puzzle…`

/** The background's `ext`. */
export const EXT_API_BACKGROUND = `// ext — фон расширения (свой процесс, живёт, пока расширение включено)
ext.onMessage((msg, { tabId, url }) => …)   // от скриптов страниц: qa.send
ext.onAsk(async (msg, { tabId, url }) => answer)   // вопрос скрипта страницы: qa.ask
//   ставь обработчики сразу, до первого await: запуск фона ждётся 30 с
await ext.tabs.list()             // [{ id, url, title, audible }]
ext.tabs.send(tabId, msg)         // в скрипт страницы: qa.onMessage
ext.tabs.open(url)
ext.ui.set(id, { icon, text, title, place: 'bar' | 'tab', active, order, value, step })
ext.ui.remove(id)
ext.ui.onClick(id, tabId => …)    // tabId — вкладка, на которой нажали
ext.ui.onChange(id, (value, tabId) => …)   // колесо мыши над кнопкой с value (0–100)
ext.storage.get(key) / .all() / .set(key, value)

// трафик браузера; фильтр: { urls, types, methods } (пусто — всё)
//   urls: '*', 'site.com', '*.site.com', '*://*.site.com/api/*'
//   types: mainFrame, subFrame, script, xhr, image, media, stylesheet, font…
ext.traffic.onRequest(filter, req => ({ cancel: true } | { redirect: url } | undefined))
ext.traffic.onRequestHeaders(filter, req => ({ requestHeaders } | { cancel: true }))
ext.traffic.onResponseHeaders(filter, res => ({ responseHeaders, statusLine } | { cancel: true }))
ext.traffic.onDone(filter, req => …)   // запрос выполнен: { …, status, body } — тело запроса текстом (до 256 КБ);
//   только запросы страниц сайтов из sites к сайтам из sites (page — чья страница); ничего не меняет и не задерживает; так видно, что сайт сохранил изменение
// req: { id, url, method, type, tabId, requestHeaders, responseHeaders, status }
// каждый вызов возвращает функцию отписки; ответ ждётся до 2 с
// «Трафик только через расширение»: фон упал / не ответил — запрос блокируется

// fetch, URL, crypto, setTimeout / setInterval, console (→ консоль расширения)

// ── ext.app — само приложение; только в фоне (скрипт страницы просит фон: qa.ask) и только то, что открыто в access ──
// одновременно ждут до 20 вызовов расширения, открытые окна тоже: длинные списки — по очереди
${appHelp()}`

/** The whole of it, with what an extension is made of — for the agent. */
export const EXT_API_HELP = `Расширение встроенного браузера: name, on, sites (шаблоны сайтов: app.example.com, *.example.com, префикс адреса, * — все), css (на каждую страницу сайтов), js (скрипт страницы, в её мире, когда она готова), background (код фона: свой процесс, пока расширение включено; '' — нет), strict (трафик сайтов только через фон: фон не работает — запросы блокируются), access (что из приложения открыто фону: ext.app), keepOpen (адрес страницы сайта, открытой в фоне, пока расширение включено: скрипт страницы и её кнопки работают без открытой вкладки — плеер играет дальше; кнопки страницы с place: 'tab' стоят тогда на панели; пользователь открывает её во вкладке кнопкой на панели, закрытая вкладка уходит обратно в фон).

Регулировка (громкость, скорость, яркость…) — кнопка с value 0–100 и qa.ui.onChange / ext.ui.onChange: колесо мыши над ней меняет значение, своё поле ввода не делай.

Действие приложения по событию сайта: триггер (qa.onOpen / each / watch / button, кнопка панели или ext.traffic.onDone) → данные берёт скрипт страницы → qa.ask → фон (ext.onAsk) → при желании ext.app.ui.form → ext.app.…
Изменение на сайте с вопросом: окно с полями — ext.app.ui.form, своё на странице не рисуй; ответ вернулся в скрипт страницы → он шлёт запрос сайту (fetch — от имени вошедшего пользователя) → удалось — qa.ask на запись в приложение; сайт отказал — покажи окно снова: причина в text, введённое в value.

Скрипт страницы:
${EXT_API_PAGE}

Фон:
${EXT_API_BACKGROUND}`
