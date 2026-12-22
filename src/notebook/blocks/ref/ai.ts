/** How an agent writes a value shown live. */
export const REF_GUIDE = [
  '```json ref=checks.list',
  '```',
  '- Показывает значение из контекста заметки; view=table — таблицей.',
  '- watch — показывать вживую, пока блок-источник выполняется (поток логов оболочки, emit); без него — когда закончит.',
].join('\n')
