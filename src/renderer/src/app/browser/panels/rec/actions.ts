import type { ActionSet } from '../../../../../../shared/actions/action'

const OWN = { none: 'запись включает человек; запросы сайта ИИ видит через карту API' } as const

/** The recording of the pages' requests turned on and off. */
export const actions: ActionSet = {
  order: 42,
  of: 'panel:rec',
  actions: {
    start: {
      title: 'Записывать запросы страниц',
      words: ['запись запросов', 'записать запросы', 'начать запись запросов', 'xhr', 'fetch', 'record requests'],
      about: 'панель «Запись» открыта и собирает запросы всех вкладок',
      icon: 'rec',
      risk: 'write',
      ai: OWN,
    },
    stop: {
      title: 'Остановить запись запросов',
      words: ['остановить запись запросов', 'stop recording requests'],
      about: 'записанное остаётся в панели «Запись»',
      icon: 'stop',
      risk: 'write',
      ai: OWN,
    },
  },
}
