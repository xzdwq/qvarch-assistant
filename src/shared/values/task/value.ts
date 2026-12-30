import { JIRA_KEY } from '../../jira'
import type { ValueType } from '../value'

/** A task, by its key (one's own — Q-7). */
export const value: ValueType = {
  title: 'задача',
  example: 'ABC-12',
  thing: 'task',
  spotted: true,
  read: (t) => {
    const key = t.trim().toUpperCase()
    return JIRA_KEY.test(key) ? key : undefined
  },
}
