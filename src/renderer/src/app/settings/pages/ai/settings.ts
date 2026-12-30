import { THINK_MODES, THINK_TITLES, WORK_SHOWN, WORK_SHOWN_TITLES, type ThinkMode, type WorkShown } from '../../../../../../shared/agent/workPrefs'
import type { SettingSet } from '../../settingField'

const OWN = { none: 'как работают ИИ, решает человек' } as const

/** «ИИ-агенты»'s simple settings: their work as the chats show it (the profiles, their access, the harness — the section's own). */
export const settings: SettingSet = {
  workShown: {
    title: 'Ход работы ИИ: показывать в чатах',
    label: 'Показывать в чатах',
    words: ['ход работы', 'инструменты', 'рассуждения', 'чат', 'thinking'],
    about: 'инструменты и рассуждения под ответом; токенов не тратит',
    kind: 'choice',
    options: WORK_SHOWN.map((id) => ({ id, title: WORK_SHOWN_TITLES[id], words: [id] })),
    read: (s) => s.agentWork.show,
    write: (v) => ({ agentWork: { show: v as WorkShown } }),
    ai: OWN,
  },
  think: {
    title: 'Рассуждения модели',
    words: ['рассуждения', 'мышление', 'думать', 'thinking', 'reasoning'],
    about: 'просить ли модель рассуждать; включены — ответы могут стать дороже',
    kind: 'choice',
    options: THINK_MODES.map((id) => ({ id, title: THINK_TITLES[id], words: [id] })),
    read: (s) => s.agentWork.think,
    write: (v) => ({ agentWork: { think: v as ThinkMode } }),
    ai: OWN,
  },
}
