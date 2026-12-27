/** What the agent is told of the scripts (in full — on demand). */
export const SCRIPTS_GUIDE = `Порядок: запросы before → preScript → сам запрос → проверки → postScript. У папки preScript и postScript действуют на каждый её запрос: от внешней папки к запросу.
Скрипт — тело async-функции на JavaScript: const, if, циклы, await, return. Собственной работы без ожидания — до 5 с.
- qa.set('имя', значение) — переменная для {{имя}} (не строка — как JSON); qa.get('имя'); qa.log(…) — в журнал.
- req — этот запрос (чтение). В postScript есть res: status, statusText, json(), body, header('имя'), headers, time. Что вернёт return — результат запуска.
- await qa.run('Имя запроса' | 'папка/имя' | id) — выполнить запрос коллекции с его скриптами, вернёт его ответ (как res).
- await qa.send('https://…' | {url, method, headers, body, form}) — отправить свой запрос; body — текст или объект (JSON).
- await qa.wait(мс) — подождать.
- pm.* из Postman: pm.variables / environment / collectionVariables / globals (get, set, unset, has), pm.response (code, json(), text(), headers.get, responseTime, to.have.status), pm.test, pm.expect, pm.sendRequest, pm.request, pm.info. Итоги pm.test — среди проверок.
Нет: файлов, require, DOM. Токен для других запросов: postScript запроса входа — qa.set('token', res.json().access_token), а он сам — в before.
Простая проверка статуса или поля — не скриптом, а checks.`
