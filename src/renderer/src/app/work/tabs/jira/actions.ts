import type { ActionSet } from '../../../../../../shared/actions/action'

/** Jira: fetched again now. */
export const actions: ActionSet = {
  order: 21,
  of: 'work:jira',
  actions: {
    sync: {
      title: 'Синхронизировать Jira',
      words: ['синхронизация', 'обновить задачи', 'обновить jira', 'sync jira'],
      about: 'задачи обновляются с сервера сейчас, не дожидаясь срока',
      icon: 'refresh',
      risk: 'write',
      ai: true,
      relates: ['setting:jira'],
    },
  },
}
