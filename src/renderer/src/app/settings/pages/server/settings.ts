import type { ChatSendKey } from '../../../../../../shared/transport/constants'
import type { SettingSet } from '../../settingField'

const OWN = { none: 'как писать и о чём уведомлять, решает человек' } as const

/** The chat's simple settings (the server's address and keys — the section's own; a chat's own way is kept by the chat). */
export const settings: SettingSet = {
  sendKey: {
    title: 'Чат: отправка сообщения',
    label: 'Отправка сообщения',
    words: ['отправка', 'enter', 'ctrl enter', 'чат', 'send'],
    about: 'какой клавишей сообщение уходит',
    kind: 'choice',
    options: [
      { id: 'enter', title: 'Enter (Shift+Enter — новая строка)', words: ['enter'] },
      { id: 'ctrlEnter', title: 'Ctrl+Enter (Enter — новая строка)', words: ['ctrl'] },
    ],
    read: (s) => s.chat.sendKey,
    write: (v) => ({ chat: { sendKey: v as ChatSendKey } }),
    ai: OWN,
  },
  notifyAll: {
    title: 'Уведомления о сообщениях всех чатов',
    words: ['уведомления', 'оповещения', 'чат', 'notifications'],
    about: 'когда окно не на переднем плане; у чата — свой переключатель 🔔',
    kind: 'flag',
    note: 'Когда окно не на переднем плане; у чата — свой переключатель 🔔.',
    read: (s) => s.chat.notifyAll,
    write: (v) => ({ chat: { notifyAll: v === true } }),
    ai: OWN,
  },
}
