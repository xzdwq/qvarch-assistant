/** How an agent writes a template block. */
export const TPL_GUIDE = [
  '```md template name=summary',
  '✅ **{{ user.body.email }}** — заказов: {{ rows.length }}',
  '```',
  'Markdown с {{ значениями }}; публикуется заполненным под своим именем. Нет значения — ошибка блока.',
].join('\n')
