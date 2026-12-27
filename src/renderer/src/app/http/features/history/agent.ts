import type { HttpHistoryItem } from '../../../../../../shared/httpAnswer'

/** The kept runs, the latest first: a line each. */
export const historyText = (list: readonly HttpHistoryItem[]): string =>
  list.length ? list.map((i) => `${i.id} · ${new Date(i.at).toLocaleString('ru')}${i.env ? ` · ${i.env}` : ''} · ${i.status ?? 'нет ответа'}${i.time === undefined ? '' : ` · ${i.time} мс`}${i.error ? ` · ${i.error}` : ''}`).join('\n') : 'Прошлых ответов нет (запрос не запускался или история выключена)'
