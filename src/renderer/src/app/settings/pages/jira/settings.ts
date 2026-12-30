import type { SettingSet } from '../../settingField'
import { SYNC_DEFAULT, SYNC_EVERY } from '../../syncEvery'

/** «Jira»'s simple settings (the connection and the projects — kept with «Сохранить»). */
export const settings: SettingSet = {
  every: {
    title: 'Jira: синхронизация каждые',
    label: 'Синхронизация каждые',
    words: ['jira', 'синхронизация', 'sync', 'интервал'],
    about: 'как часто задачи обновляются с сервера',
    kind: 'choice',
    options: SYNC_EVERY,
    unit: 'мин',
    read: (s) => String(s.jira.syncMin ?? SYNC_DEFAULT),
    write: (v) => ({ jira: { syncMin: Number(v) } }),
    ai: { none: 'подключение к Jira настраивает человек' },
  },
}
