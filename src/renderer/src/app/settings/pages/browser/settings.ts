import type { BrowserSettings } from '../../../../../../shared/browser/tabs'
import type { ActionSaid } from '../../../../../../shared/actions/action'
import type { SettingSaid, SettingSet } from '../../settingField'

const SAFETY = { none: 'доступ сайтов и защищённость соединения решает человек' } as const
type Flag = { [K in keyof BrowserSettings]: BrowserSettings[K] extends boolean ? K : never }[keyof BrowserSettings]
const flag = (key: Flag, said: { title: string; label?: string; words: readonly string[]; about: string; note: string; group?: string; ai: ActionSaid['ai'] }): SettingSaid => ({
  group: 'pages',
  ...said,
  kind: 'flag',
  read: (s) => s.browser[key],
  write: (v) => ({ browser: { [key]: v === true } }),
})

/** «Браузер»'s simple settings (the sign-in domains, the User-Agent, Chromium's switches, the import — the section's own). */
export const settings: SettingSet = {
  history: flag('history', {
    title: 'Сохранять историю посещений',
    words: ['история', 'посещения', 'history'],
    about: 'открытые страницы запоминаются 90 дней, только на этом компьютере',
    note: 'Открытые страницы запоминаются по дням, со временем открытия: 90 дней, только на этом компьютере. По ним же — подсказки в строке адреса. Сама история — в разделе «Браузер»: кнопка с часами или Ctrl+H. Выключение не удаляет уже сохранённое.',
    ai: { none: 'историю посещений ведёт человек' },
  }),
  badCerts: flag('acceptBadCerts', {
    title: 'Открывать сайты с недоверенным сертификатом',
    words: ['сертификат', 'https', 'certificate', 'самоподписанный'],
    about: 'сразу, с красным замком перед адресом; выключено — с вопросом',
    note: 'Свой (самоподписанный), просроченный или выданный на другое имя — как у внутренних сайтов. Такой сайт открывается сразу, замок перед адресом становится красным: защищённость соединения тогда не гарантируется. Выключено — Qvarch спросит; а не загрузившаяся часть страницы (счётчик, реклама) больше не заменяет страницу ошибкой.',
    ai: SAFETY,
  }),
  sitePermissions: flag('sitePermissions', {
    title: 'Камера, микрофон и чтение буфера обмена — сайтам',
    words: ['камера', 'микрофон', 'буфер обмена', 'разрешения', 'permissions'],
    about: 'всем сайтам без вопросов или никому',
    note: 'Включено — разрешено всем сайтам без вопросов (так работают и сценарии Playwright во встроенном браузере). Выключено — запрещено всем сайтам. Копирование в буфер разрешено всегда.',
    ai: SAFETY,
  }),
  elementFrame: flag('elementFrame', {
    title: 'Рамка элемента под курсором на страницах',
    words: ['рамка', 'элемент', 'инспектор', 'inspector', 'element'],
    about: 'рамка и карточка элемента под курсором на всех вкладках',
    note: 'На всех вкладках — и без открытого инспектора; тот же переключатель есть в его панели.',
    ai: true,
  }),
  sleep: {
    title: 'Неактивная вкладка засыпает через',
    group: 'pages',
    words: ['вкладка', 'сон', 'память', 'засыпает', 'sleep', 'memory'],
    about: 'уснувшая вкладка освобождает память и загружается заново, когда её открывают',
    note: 'Каждая вкладка браузера — отдельный процесс (сотни МБ памяти). Уснувшая вкладка остаётся в списке и загружается заново, когда вы её открываете. Не засыпают: показанные, с открытыми инструментами разработчика, в режиме устройства, со звуком и во время записи запросов.',
    kind: 'choice',
    options: [{ id: '0', title: 'никогда', words: ['never', 'не засыпает'] }, ...[5, 15, 30, 60].map((m) => ({ id: String(m), title: `${m} мин` }))],
    unit: 'мин',
    read: (s) => String(s.browser.sleepMin),
    write: (v) => ({ browser: { sleepMin: Number(v) } }),
    ai: true,
  },
  sandbox: flag('pageSandbox', {
    title: 'Страницы в песочнице',
    group: 'processes',
    words: ['песочница', 'sandbox', 'процессы'],
    about: 'песочница Chromium отделяет сайт от компьютера',
    note: 'Песочница Chromium отделяет сайт от компьютера. Если антивирус или контроль приложений не дают её процессу запуститься (страница сразу «падает»), выключите: страницы будут работать как само окно приложения. Действует для страниц, открытых после переключения; уже открытые — после «Перезапустить» или перезапуска приложения.',
    ai: SAFETY,
  }),
}
