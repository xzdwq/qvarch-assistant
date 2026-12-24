import type { AppArea } from '../appArea'

export const area: AppArea = {
  order: 20,
  title: 'Задачи',
  icon: 'checkSquare',
  about: 'читать задачи приложения: свои и из подключённой Jira',
  methods: {
    get: `await ext.app.tasks.get(keyOrId)      // задача как она сейчас; нет такой — null
// { key, summary, status, category: 'new' | 'indeterminate' (в работе) | 'done', type, project, estimateSec, spentSec, assignee, mine,
//   description, statusChange: { id, from, to, at, mine } — последняя смена статуса, stale: true — источник не ответил, данные прежние }`,
    find: `await ext.app.tasks.find(text)        // поиск по списку приложения: [{ key, summary, status, category }]`,
    field: `await ext.app.tasks.field(keyOrId, 'Название или id поля')  // значение любого поля как есть; пустое — null`,
  },
}
