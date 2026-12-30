import type { GeneralCommand } from '../command'

/** An emoji picked from the «@» sub-menu by its name. */
export const command: GeneralCommand = {
  id: 'emoji',
  safe: true,
  order: 20,
  group: 'text',
  title: 'Эмодзи',
  hint: 'Выбрать эмодзи — пишите название по-русски или по-английски',
  icon: 'sparkles',
  words: ['эмодзи', 'эмоджи', 'emoji', 'смайл', 'smile', 'smiley'],
  run: (c) => ({ kind: 'insertText', text: c.latin ? '@emoji ' : '@эмодзи ', keepMenu: true }),
  fieldPick: 'emoji',
  // (in a template the emoji itself goes as a word)
  preset: false,
  ai: { none: 'меню выбора для человека; ИИ пишет эмодзи прямо в тексте' },
}
