import type { AppArea } from '../appArea'

export const area: AppArea = {
  order: 30,
  title: 'Моя работа',
  icon: 'clock',
  about: 'добавлять записи времени и читать записи дня',
  methods: {
    add: `await ext.app.work.add({ task, label, minutes, day, start, kind, description })  // → { id, day, start, end }
// нужны minutes и task ('KEY-1' или { key, summary }) или label; day — сегодня, start ('HH:MM') — сейчас, kind — задача
// время занято — запись встаёт параллельно, остальные не сдвигаются`,
    list: `await ext.app.work.list({ day, task }) // записи дня: [{ id, start, end, minutes, label, kind, task }]`,
  },
}
