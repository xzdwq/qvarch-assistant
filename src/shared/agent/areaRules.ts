import type { ToolArea } from './toolPolicy'

/**
 * How to work in an area, said only when the area is at hand: its section is where the person is, the chat has a
 * document (the notebook), or the agent loaded the area's tools (`tools_load` returns them). The rest of the time the
 * model is told the areas by a line each — the details cost nothing until wanted.
 */
export const AREA_RULES: Record<ToolArea, readonly string[]> = {
  core: [],
  work: [
    '«Взять в работу» — work_take: плашки-черновики задач на свободное рабочее время. Задачи в Jira (статус, поля, комментарии) не менять.',
    'Таймлайн дня — ряды: 0 основной, 1, 2… параллельные (work_today). Поставить на время и подвинуть остальные — work_shift, потом work_block_add; переставить, сменить ряд — work_block_edit; удалить — work_block_delete.',
  ],
  notebook: [
    'Документ — заметка Markdown с компонентами приложения (как писать каждый — note_components); где компонент подходит, вставляй его, а не самодельную замену.',
    'Работа — в документе чата: длинный результат — его раздел (doc_section), точечно — doc_edit; в ответе итог и ссылка [[Документ#Раздел]]. Заметки по ссылкам — контекст: читай и выполняй (note_run меняет только результаты), не правь без нужды; нужны их значения — блок ```values с from: [[Заметка]].',
    'Автотесты Playwright: как писать и готовые проверки — qvarch_guide, навешивать — pw_check (матрица поля — kind=matrix, перебор запроса — kind=fuzz, значения — pw_check_values). Основа теста — записанный пользователем сценарий; локаторы бери из page_look, не выдумывай.',
  ],
  browser: [
    'Встроенный браузер — постоянный профиль пользователя: его входы (SSO, cookie), localStorage, IndexedDB сохраняются между запусками. Вкладки browser_*, замер page_perf и сценарий Playwright с browser=qvarch (in=<браузер заметки> — в фоне, не мешая пользователю) работают под его авторизацией — пользуйся ею, чтобы найти и сделать нужное на его сайтах. Сценарий во внешнем браузере получает его вход только с флагом session (cookie и localStorage). Сайт просит войти — попроси пользователя войти во вкладке раздела «Браузер» (вход сохранится); пароли сам не вводи и не спрашивай.',
    'Проверить страницу: ошибки сети, консоли и страницы — browser_check (панель «Проверка»), устройство сайта и скорость — page_inspect (инспектор). Пользователь видит их панели в браузере.',
    'Скорость, вес, оптимизация страницы — page_perf: замер первого визита на телефоне / компьютере и медленной сети (файлы и размеры, Web Vitals, видео, анимации); выводы — по его цифрам, не по своему page_eval.',
  ],
  http: ['Запрос, нужный пользователю, — в раздел HTTP (http_save, общие значения — {{переменные}}), проверка — http_run; изменяющие методы выполняются с его подтверждением.'],
  terminal: [
    'Базы данных: блок ```sql db=<имя> — подключение только из db_connections, поля — из db_schema, запрос проверь db_query.',
    'Команда сейчас — term_run в терминале приложения (с подтверждением, пользователь её видит); вывод — term_read.',
    'Серверы: блок ```powershell / ```bash run (по SSH — ssh=<id> из ssh_sessions); без явного разрешения в этом разговоре — только чтение и проверки.',
  ],
  release: [],
  tools: [],
}

/** The rules of the areas at hand, as lines (each area once, in the areas' order). */
export const areaRulesFor = (areas: Iterable<ToolArea>): string[] => [...new Set(areas)].flatMap((a) => AREA_RULES[a])
