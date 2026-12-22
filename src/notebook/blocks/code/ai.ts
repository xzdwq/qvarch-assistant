/** How an agent writes a code block. */
export const CODE_GUIDE = [
  'JS / TS в отдельном процессе Node:',
  '```ts run name=checks',
  'const list = []',
  "list.push({ name: 'статус 200', ok: login.status === 200 })",
  "console.log('проверок', list.length)",
  "set('token', login.body.data.access_token)   // опубликовать ещё переменную",
  'return { passed: list.filter(c => c.ok).length, list }',
  '```',
  '- TS — типы просто вырезаются. Есть fetch, URL, setTimeout, console.*.',
  "- return — результат под именем блока; set('имя', значение) — ещё переменные; emit — копить по ходу (см. «Накопление»).",
  '- Флаг lib (```ts lib) — общие функции: не выполняется сам, подставляется перед каждым блоком кода и Playwright.',
  "- runs — состояние всех блоков заметки ({ имя: { kind, state: 'ok'|'error'|'none', ms, error, status, steps, soft } }) — для отчёта в конце.",
  '- timeout=120 — лимит секунд (по умолчанию 30).',
].join('\n')
