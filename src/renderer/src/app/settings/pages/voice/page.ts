import { PERSON_SETS, type SettingsPage } from '../../settingsPage'

/** «Голос» in the settings. */
export const page: SettingsPage = {
  order: 60,
  icon: 'mic',
  label: 'Голос',
  words: ['голос', 'voice', 'диктовка', 'dictation', 'микрофон', 'microphone', 'распознавание речи', 'speech'],
  relates: ['block:audio'],
  appliesAtOnce: true,
  ai: PERSON_SETS('микрофон, распознавание речи на этом компьютере , сочетание клавиш диктовки и правила для её текста'),
}
