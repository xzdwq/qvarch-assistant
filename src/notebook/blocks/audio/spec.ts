import { AUDIO_EMBED } from '../../../shared/vault'
import type { BlockSpec } from '../../domain/blockSpec'
import { fixedHeight, singleLine } from '../detectors'

/** A voice recording embedded on a line of its own (![[.audio/….webm]]); «@аудио» starts recording at once. */
export const spec: BlockSpec<'audio'> = {
  kind: 'audio',
  ai: {
    guide: 'Запись голоса — отдельная строка ![[.audio/<файл>.webm]]: плеер в заметке. Файл WebM кладёт в хранилище media_add (по ссылке); запись, что уже есть в другой заметке, — та же строка. Записать голос может только человек (@аудио).',
  },
  title: 'Аудио',
  detect: singleLine(40, AUDIO_EMBED),
  estimateHeight: fixedHeight(48),
  rawEditable: false,
  // (a player in one line — nothing to fold to)
  fold: 'none',
  commands: [
    {
      id: 'audio',
      order: 10,
      group: 'media',
      title: 'Аудио',
      hint: 'Записать голос в заметку — запись начнётся сразу',
      icon: 'mic',
      words: ['аудио', 'audio', 'голос', 'voice', 'запись', 'record', 'диктовка'],
      run: () => ({ kind: 'request', action: 'record' }),
      preset: false,
    },
  ],
}
