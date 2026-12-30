import { cleanSafePrefs, SAFE_IDLE_RANGE } from '../../../../../../shared/safe/safe'
import type { SettingSet } from '../../settingField'

/** «Сейф»'s simple settings (the key file — the section's own). */
export const settings: SettingSet = {
  lockAfter: {
    title: 'Сейф: блокировать без действий',
    label: 'Блокировать без действий, мин',
    words: ['блокировка', 'блокировать', 'сейф', 'lock'],
    about: 'действия — ввод, прокрутка, движение мыши над документом',
    kind: 'number',
    ...SAFE_IDLE_RANGE,
    unit: 'мин',
    read: (s) => cleanSafePrefs(s.safe).idleMin,
    write: (v) => ({ safe: { idleMin: Number(v) } }),
    ai: { none: 'защиту своих документов настраивает человек' },
  },
}
