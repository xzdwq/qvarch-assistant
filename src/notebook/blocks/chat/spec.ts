import type { BlockSpec } from '../../domain/blockSpec'
import { fenceOfLang, fixedHeight } from '../detectors'

/** A chat of the transport server right in the note (```chat); «@чат» offers the rooms of this device. */
export const spec: BlockSpec<'chat'> = {
  kind: 'chat',
  ai: { none: 'переписка людей через сервер: ИИ отвечает в чате, а не вставляет его' },
  title: 'Чат',
  detect: fenceOfLang('chat'),
  estimateHeight: fixedHeight(460),
  rawEditable: true,
  // (folds on its own — the fold shared with the island)
  fold: 'none',
  commands: [
    {
      id: 'chat',
      order: 230,
      group: 'media',
      title: 'Чат',
      hint: 'Переписка через сервер прямо в заметке (Настройки → Сервер и чат)',
      icon: 'chat',
      words: ['чат', 'chat', 'переписка', 'сообщения', 'messages', 'обсуждение'],
      run: (c) => ({ kind: 'insertText', text: c.latin ? '@chat ' : '@чат ', keepMenu: true }),
      // (from a template: a new chat of its own)
      preset: () => ({ kind: 'make', what: 'chat' }),
    },
  ],
}
