/** How an agent writes a loop. */
export const LOOP_GUIDE = [
  '<!-- qa:loop name=answers parallel=1 -->',
  '```js loop',
  'for (const u of users) await body({ u })',
  '```',
  '```http name=user',
  'GET {{ config.base }}/users/{{ u.id }}',
  '```',
  '<!-- /qa:loop -->',
  '- Заголовок — обычный JS; body({ … }) — один проход, его значения — переменные блоков внутри.',
  '- После цикла имя каждого блока внутри — массив его значений по проходам (user[0].status), имя цикла — записи проходов (или то, что вернул заголовок).',
  '- parallel=N — проходов одновременно (с Playwright внутри — всегда по одному), max=… — предел проходов, timeout=… — секунд на весь цикл (паузы входят), pause=5 — пауза между проходами в секундах, pause=2-8 — случайная в диапазоне (дробные можно: 0.5-1.5), soft.',
  '- note_run(path, block: "answers") — выполнить один цикл.',
].join('\n')
