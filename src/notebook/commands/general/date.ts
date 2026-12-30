import { formatDate } from '../../../shared/dateFormat'
import type { GeneralCommand } from '../command'

/** Today's date (and time) in the format the person chose last. */
export const command: GeneralCommand = {
  id: 'date',
  safe: true,
  order: 340,
  group: 'text',
  title: 'Дата',
  hint: 'Сегодняшняя дата — значок рядом с ней меняет дату, время и формат',
  icon: 'calendar',
  words: ['дата', 'сегодня', 'date', 'today', 'now'],
  run: (c) => {
    const d = c.now()
    const day = `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`
    return { kind: 'insertText', text: `${formatDate({ day, time: `${String(d.getHours()).padStart(2, '0')}:${String(d.getMinutes()).padStart(2, '0')}` }, c.dateFormat())} ` }
  },
  ai: { none: 'дата — обычный текст: ИИ пишет её сам' },
}
