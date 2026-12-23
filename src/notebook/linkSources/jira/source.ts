import type { LinkSource } from '../linkSource'

/** Jira tasks: `[KEY-1 Название](qvarch://jira/KEY-1)`. */
export const source: LinkSource = { title: 'Задачи Jira', icon: 'jira', order: 50, link: 'jira' }
