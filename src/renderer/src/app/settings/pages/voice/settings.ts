import { SPEECH_LANGUAGES, speechLanguageOr } from '../../../../../../shared/voice/speechModels'
import type { SettingSet } from '../../settingField'

const OWN = { none: 'микрофон и распознавание речи включает человек' } as const

/** «Голос»'s simple settings (the microphone, the models, the key and the rules — the section's own). */
export const settings: SettingSet = {
  enabled: {
    title: 'Распознавание речи',
    label: 'Расшифровка включена',
    group: 'flags',
    words: ['расшифровка', 'распознавание', 'голос', 'диктовка', 'speech'],
    about: 'голосовые заметки, записи звонков и диктовка — на этом компьютере',
    kind: 'flag',
    read: (s) => s.voice.enabled,
    write: (v) => ({ voice: { enabled: v === true } }),
    ai: OWN,
  },
  auto: {
    title: 'Расшифровывать сразу после записи',
    label: 'Сразу после записи',
    group: 'flags',
    words: ['расшифровка', 'авторасшифровка', 'transcribe'],
    about: 'текст появляется сам, как только запись закончена',
    kind: 'flag',
    idle: (s) => !s.voice.enabled,
    read: (s) => s.voice.autoTranscribe,
    write: (v) => ({ voice: { autoTranscribe: v === true } }),
    ai: OWN,
  },
  language: {
    title: 'Язык речи',
    group: 'language',
    words: ['язык', 'язык речи', 'русский', 'английский', 'language'],
    about: 'на каком языке говорят в записях',
    kind: 'choice',
    options: SPEECH_LANGUAGES.map((l) => ({ id: l.id, title: l.label, words: [l.id] })),
    idle: (s) => !s.voice.enabled,
    read: (s) => speechLanguageOr(s.voice.language),
    write: (v) => ({ voice: { language: speechLanguageOr(v) } }),
    ai: OWN,
  },
}
