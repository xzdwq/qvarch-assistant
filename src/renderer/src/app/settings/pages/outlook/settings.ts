import type { SettingSet } from '../../settingField'
import { SYNC_DEFAULT, SYNC_EVERY } from '../../syncEvery'

const OWN = { none: 'подключение календаря настраивает человек' } as const

/** «Outlook и Teams»'s simple settings (where the meetings come from and the sign-in — the section's own). */
export const settings: SettingSet = {
  every: {
    title: 'Outlook: синхронизация каждые',
    label: 'Синхронизация каждые',
    group: 'every',
    words: ['outlook', 'календарь', 'синхронизация', 'sync', 'интервал'],
    about: 'как часто встречи обновляются из календаря',
    kind: 'choice',
    options: SYNC_EVERY,
    unit: 'мин',
    read: (s) => String(s.outlook.syncMin ?? SYNC_DEFAULT),
    write: (v) => ({ outlook: { syncMin: Number(v) } }),
    ai: OWN,
  },
  meetings: {
    title: 'Встречи из календаря на таймлайн',
    group: 'flags',
    words: ['встречи', 'календарь', 'outlook', 'meetings'],
    about: 'встречи Outlook становятся блоками «Встреча»',
    kind: 'flag',
    read: (s) => s.outlook.meetings,
    write: (v) => ({ outlook: { meetings: v === true } }),
    ai: OWN,
  },
  presence: {
    title: 'Статус Teams как признак созвона',
    group: 'flags',
    words: ['teams', 'статус', 'созвон', 'presence'],
    about: 'статус «В звонке»; только через Microsoft Graph',
    kind: 'flag',
    idle: (s) => s.outlook.source !== 'graph',
    read: (s) => s.outlook.presence,
    write: (v) => ({ outlook: { presence: v === true } }),
    ai: OWN,
  },
}
