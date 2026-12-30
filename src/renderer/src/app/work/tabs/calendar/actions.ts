import type { ActionSet } from '../../../../../../shared/actions/action'

/** Outlook: fetched again now. */
export const actions: ActionSet = {
  order: 22,
  of: 'work:calendar',
  actions: {
    sync: {
      title: 'Синхронизировать Outlook',
      words: ['синхронизация', 'обновить встречи', 'обновить календарь', 'sync outlook'],
      about: 'встречи обновляются из календаря сейчас, не дожидаясь срока',
      icon: 'refresh',
      risk: 'write',
      ai: true,
      relates: ['setting:outlook'],
    },
  },
}
