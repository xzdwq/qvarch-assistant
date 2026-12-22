/** How an agent writes a data block. */
export const DATA_GUIDE = [
  '```json name=config',
  '{ "base": "https://app.example.com", "user": "test" }',
  '```',
  '(или yaml name=…). Публикуется сразу, без запуска. Мок-данные удобно класть через data_set.',
].join('\n')
