import type { GeneralCommand } from '../command'

/** A currency's sign picked from the «@» sub-menu by its name, code or country (₽, $, €, ₸…). */
export const command: GeneralCommand = {
  id: 'currency',
  safe: true,
  order: 345,
  group: 'text',
  title: 'Валюта',
  hint: 'Знак валюты — пишите название, код или страну: рубль, USD, тенге, Япония',
  icon: 'coins',
  words: ['валюта', 'деньги', 'знак', 'рубль', 'доллар', 'евро', 'currency', 'money', 'sign'],
  run: (c) => ({ kind: 'insertText', text: c.latin ? '@currency ' : '@валюта ', keepMenu: true }),
  fieldPick: 'currency',
  // (in a template the sign itself goes as a word)
  preset: false,
  ai: { none: 'меню выбора для человека; ИИ пишет знак валюты прямо в тексте' },
}
