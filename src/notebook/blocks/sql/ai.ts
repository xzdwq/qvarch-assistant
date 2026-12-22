/** How an agent writes a database query block (and finds what to write in it). */
export const SQL_GUIDE = [
  'Только чтение:',
  '```sql db=main name=rows',
  'select id, status from orders where customer_id = {{ user.body.id }}',
  '```',
  '- db — только имя подключения из db_connections (настройки там, не в заметке). Подходящего нет — скажи пользователю: не выдумывай и не создавай подключение.',
  '- Поля таблицы — из db_schema (тот же источник, что ER-диаграмма компонента); перечисляй их явно (select id, name from product), не select *.',
  '- Запрос сначала проверь db_query (первые строки), потом вставляй блок и выполни его note_run.',
  '- Значения {{ }} уходят параметрами, а не текстом. Результат: rows = массив объектов ({{ rows[0].status }}, rows.length).',
  '- Пользователь просит скрыть поля (email, id…) — блок с hide=email,id (```sql db=main name=rows hide=email,id), и пробный db_query — с тем же hide.',
].join('\n')
