import type { ActionSet } from '../../../../shared/actions/action'

/** «Моя работа»: what is put into it. */
export const actions: ActionSet = {
  order: 20,
  of: 'section:work',
  actions: {
    newTask: {
      title: 'Новая задача',
      words: ['создать', 'создать задачу', 'добавить задачу', 'своя задача', 'new task', 'create task', 'create', 'todo'],
      about: 'своя задача приложения (Q-…), не в Jira',
      icon: 'checkSquare',
      takes: { title: { title: 'что сделать', type: 'text' }, due: { title: 'срок', type: 'date', optional: true }, description: { title: 'подробности', type: 'text', optional: true } },
      gives: 'task',
      risk: 'write',
      ai: true,
      stays: true,
    },
    record: {
      title: 'Начать запись времени',
      words: ['запись', 'начать запись', 'записать время', 'таймер', 'начать работу', 'start timer', 'track time', 'record'],
      about: 'событие начинается сейчас и идёт само, пока его не остановят; записей может быть несколько',
      icon: 'rec',
      takes: { label: { title: 'что делаю', type: 'text', optional: true } },
      risk: 'write',
      ai: { none: 'запись своего времени ведёт человек; время работы ИИ учитывает work_track' },
      relates: ['work:work'],
    },
    recordTask: {
      title: 'Начать запись времени по задаче',
      line: 'Начать запись времени по {task}',
      words: ['запись', 'начать задачу', 'таймер', 'в работу', 'start task', 'track time'],
      about: 'событие с этой задачей начинается сейчас и идёт само',
      icon: 'rec',
      takes: { task: { title: 'задача', type: 'task' } },
      risk: 'write',
      ai: { none: 'запись своего времени ведёт человек; время работы ИИ учитывает work_track' },
      relates: ['work:work'],
    },
    stopRecord: {
      title: 'Остановить запись времени',
      words: ['остановить запись', 'закончить запись', 'остановить таймер', 'stop timer', 'stop recording'],
      about: 'все идущие записи заканчиваются сейчас',
      icon: 'stop',
      risk: 'write',
      ai: { none: 'запись своего времени ведёт человек' },
      relates: ['work:work'],
    },
  },
}
