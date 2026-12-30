import type { ActionSet } from '../../../../shared/actions/action'

/** The agents' panel: a chat begun in it. */
export const actions: ActionSet = {
  order: 60,
  of: 'block:chat',
  actions: {
    newChat: {
      title: 'Новый чат с ИИ',
      words: ['создать', 'новый чат', 'создать чат', 'спросить ии', 'агент', 'new chat', 'ask ai', 'create'],
      about: 'чат в панели ИИ',
      icon: 'chat',
      takes: { title: { title: 'название', type: 'text', optional: true } },
      risk: 'write',
      ai: { none: 'ИИ уже в чате; отдельный чат для работы он открывает через chat_fork' },
    },
  },
}
