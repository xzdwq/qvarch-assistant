import { workMd } from '../blocks/work/model'

/**
 * A day's note: one per day in the notebook's «Дни» folder (`Дни/08.12.2026.md`), made on the first ask — its date
 * as a property, the day's work from «Моя работа» (a work block for that day), a place for the day's notes.
 * Opened from «Моя работа» by its day and by an AI agent.
 */

export const DAILY_DIR = 'Дни'
const DAY = /^\d{4}-\d{2}-\d{2}$/
export const isDayKey = (s: string) => DAY.test(s) && !Number.isNaN(new Date(`${s}T12:00:00`).getTime())

/** A day's note's name: the day as `dd.mm.yyyy`. */
export const dailyNoteName = (day: string) => `${day.slice(8, 10)}.${day.slice(5, 7)}.${day.slice(0, 4)}`
/** A day's note's path in the vault. */
export const dailyNotePath = (day: string) => `${DAILY_DIR}/${dailyNoteName(day)}.md`

const WEEKDAYS = ['Воскресенье', 'Понедельник', 'Вторник', 'Среда', 'Четверг', 'Пятница', 'Суббота']
const MONTHS = ['января', 'февраля', 'марта', 'апреля', 'мая', 'июня', 'июля', 'августа', 'сентября', 'октября', 'ноября', 'декабря']
/** A day in words: «Вторник, 8 декабря 2026». */
export function dayTitle(day: string): string {
  const d = new Date(`${day}T12:00:00`)
  return `${WEEKDAYS[d.getDay()]}, ${d.getDate()} ${MONTHS[d.getMonth()]} ${d.getFullYear()}`
}

/** A new day's note's text. */
export function dailyNoteText(day: string): string {
  return ['---', `date: ${day}`, 'tags: [день]', '---', `# ${dayTitle(day)}`, '', '## Работа', workMd({ period: 'custom', from: day, to: day, view: 'list' }), '', '## Заметки', '', ''].join('\n')
}
