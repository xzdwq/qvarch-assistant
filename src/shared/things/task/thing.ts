import type { ThingKind } from '../thing'

/** A task: an own one (Q-7) or a Jira one (its key — the task’s key). */
export const thing: ThingKind = {
  order: 10,
  title: 'Задача',
  many: 'Задачи',
  words: ['задачи', 'tasks', 'issues', 'тикеты'],
  home: 'work:jira',
  icon: 'checkSquare',
  through: 'задачу',
  about: 'задача: своя (Q-7) или из Jira',
  node: (key) => ({ kind: 'jira', name: key }),
}
