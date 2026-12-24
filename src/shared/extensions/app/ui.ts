import type { AppArea } from '../appArea'

export const area: AppArea = {
  order: 10,
  title: 'Окна приложения',
  icon: 'panelTop',
  about: 'показать окно с полями для проверки и правки, уведомление, открыть заметку или день',
  methods: {
    form: `await ext.app.ui.form({ id, title, text, ok, fields: [{ id, type, label, value, required, hint, options, when, whenNot }] })
// окно приложения: значения полей { [id]: value } после «ОК»; null — отмена. Можно на любом событии перед любым действием
// type: text, textarea, number, duration (минуты), date ('YYYY-MM-DD'), time ('HH:MM'), select (options: [{ value, label }]),
//   checkbox, task ({ key, summary }), kind (вид работы), folder (папка блокнота)
// when: { status: 'dev' } или { status: ['dev', 'test'] } — поле действует, только пока у поля выше такое значение (у checkbox — true);
//   иначе его нет в окне, а с whenNot: 'disable' — видно, но недоступно; в ответе оно null
// id — метка события (ключ задачи…): то же id, пока окно открыто, — сразу null, одно событие не даёт двух окон; без id каждый вызов — своё окно
// из обработчиков, не при запуске фона; приложение закрыто или свёрнуто — окно дождётся, придёт уведомление`,
    notify: `await ext.app.ui.notify(text)         // системное уведомление`,
    open: `await ext.app.ui.open({ note: path })  // или { day: 'YYYY-MM-DD' } — показать в приложении`,
  },
}
