import { ACTIVITY_SOURCE_LABEL, DEFAULT_ACTIVITY_LOG, LOGGED_SOURCES, type LoggedSource } from '../../../../../../shared/tracker/activity'
import type { SettingSaid, SettingSet } from '../../settingField'

const PRIVACY = { none: 'что приложение записывает о человеке, решает он сам' } as const
const HABIT = { none: 'учёт рабочего времени и запуск программ настраивает человек' } as const

/** What the day's log writes down, by its source. */
const logged = (source: LoggedSource): SettingSaid => ({
  title: `Журнал дня: ${ACTIVITY_SOURCE_LABEL[source].toLowerCase().replace('ии', 'ИИ')}`,
  label: ACTIVITY_SOURCE_LABEL[source],
  group: 'log',
  words: ['журнал', 'журнал дня', 'активность', 'log'],
  about: 'писать в журнал дня, по которому ИИ заполняет плашки',
  kind: 'flag',
  read: (s) => s.activityLog?.[source] ?? DEFAULT_ACTIVITY_LOG[source],
  write: (v) => ({ activityLog: { [source]: v === true } }),
  ai: PRIVACY,
})

/** «Основное»'s simple settings (the hours, the work days and the environment are kept with «Сохранить»). */
export const settings: SettingSet = {
  lunchIdle: {
    title: 'Обед после простоя',
    label: 'Обед после простоя, мин',
    group: 'numbers',
    words: ['обед', 'простой', 'lunch', 'idle'],
    about: 'обед ставится сам, если в обеденное время нет ввода столько минут',
    kind: 'number',
    min: 1,
    max: 60,
    unit: 'мин',
    read: (s) => Math.round(s.idleThresholdSec / 60),
    write: (v) => ({ idleThresholdSec: Number(v) * 60 }),
    ai: HABIT,
  },
  callPoll: {
    title: 'Опрос созвонов',
    label: 'Опрос созвонов, сек',
    group: 'numbers',
    words: ['созвон', 'звонок', 'call'],
    about: 'как часто проверяется, идёт ли созвон',
    kind: 'number',
    min: 1,
    max: 30,
    unit: 'сек',
    read: (s) => s.sampleIntervalMs / 1000,
    write: (v) => ({ sampleIntervalMs: Number(v) * 1000 }),
    ai: HABIT,
  },
  autoStart: {
    title: 'Запускать вместе с Windows',
    group: 'flags',
    words: ['автозапуск', 'запуск', 'autostart', 'windows'],
    about: 'приложение стартует само после входа в систему',
    kind: 'flag',
    read: (s) => s.autoStart,
    write: (v) => ({ autoStart: v === true }),
    ai: HABIT,
  },
  callTitles: {
    title: 'Подписывать созвоны заголовком окна (с кем)',
    group: 'flags',
    words: ['созвон', 'заголовок', 'call title'],
    about: 'берётся только заголовок окна программы созвона (Teams, Zoom…)',
    kind: 'flag',
    read: (s) => s.captureTitles,
    write: (v) => ({ captureTitles: v === true }),
    ai: PRIVACY,
  },
  countKeys: {
    title: 'Считать комбо нажатий клавиш',
    group: 'flags',
    words: ['комбо', 'клавиши', 'нажатия', 'combo', 'keys'],
    about: 'учитывается только сам факт нажатия',
    kind: 'flag',
    read: (s) => s.countKeys,
    write: (v) => ({ countKeys: v === true }),
    ai: PRIVACY,
  },
  stopRecording: {
    title: '«Запись» останавливается в конце рабочего дня',
    group: 'flags',
    words: ['запись', 'остановка записи', 'конец дня', 'recording'],
    about: 'начатая до конца рабочего дня — в его конце; начатая после — идёт, пока её не остановят',
    kind: 'flag',
    read: (s) => s.schedule.stopRecordingAtEnd !== false,
    write: (v) => ({ schedule: { stopRecordingAtEnd: v === true } }),
    ai: HABIT,
  },
  ...Object.fromEntries(LOGGED_SOURCES.map((s) => [`log_${s}`, logged(s)])),
}
