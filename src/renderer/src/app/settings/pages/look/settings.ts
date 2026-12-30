import { CONTRAST_LABELS, CONTRASTS, SCHEME_LABELS, SCHEMES, type Scheme, type Contrast } from '../../../../../../shared/theme'
import type { SettingSet } from '../../settingField'

const SCHEME_WORDS: Record<Scheme, readonly string[]> = { dark: ['тёмная тема', 'ночная', 'dark'], light: ['светлая тема', 'дневная', 'light'], system: ['системная', 'авто', 'windows', 'system'] }
const CONTRAST_WORDS: Record<Contrast, readonly string[]> = { soft: ['soft'], normal: ['normal'], high: ['high'] }

/** «Оформление»'s simple settings (the places of the sections in the menu — MenuPlaces). */
export const settings: SettingSet = {
  scheme: {
    title: 'Тема',
    words: ['тема', 'тёмная', 'светлая', 'theme', 'dark', 'light', 'ночной режим'],
    about: 'тёмная, светлая или как в Windows; сразу во всех окнах',
    kind: 'choice',
    options: SCHEMES.map((id) => ({ id, title: SCHEME_LABELS[id], words: SCHEME_WORDS[id] })),
    read: (s) => s.ui.theme.scheme,
    write: (v) => ({ ui: { theme: { scheme: v as Scheme } } }),
    ai: true,
  },
  contrast: {
    title: 'Контраст',
    words: ['контраст', 'contrast', 'яркость'],
    about: 'насколько текст и линии отделены от фона',
    kind: 'choice',
    options: CONTRASTS.map((id) => ({ id, title: CONTRAST_LABELS[id], words: CONTRAST_WORDS[id] })),
    read: (s) => s.ui.theme.contrast,
    write: (v) => ({ ui: { theme: { contrast: v as Contrast } } }),
    ai: true,
  },
  accent: {
    title: 'Акцент',
    words: ['акцент', 'цвет', 'accent', 'color'],
    about: 'цвет выделения; свой оттенок — в настройках',
    kind: 'color',
    // (their colours are in theme.css; a picked one is kept as its concrete colour)
    options: [
      { id: 'orange', title: 'Оранжевый', cssVar: '--accent-choice-orange' },
      { id: 'turquoise', title: 'Бирюзовый', cssVar: '--accent-choice-turquoise' },
      { id: 'green', title: 'Зелёный', cssVar: '--accent-choice-green' },
      { id: 'blue', title: 'Синий', cssVar: '--accent-choice-blue' },
      { id: 'violet', title: 'Фиолетовый', cssVar: '--accent-choice-violet' },
      { id: 'amber', title: 'Янтарный', cssVar: '--accent-choice-amber' },
      { id: 'pink', title: 'Розовый', cssVar: '--accent-choice-pink' },
    ],
    read: (s) => s.ui.theme.accent,
    write: (v) => ({ ui: { theme: { accent: String(v) } } }),
    ai: true,
  },
  radius: {
    title: 'Скругление панелей',
    words: ['скругление', 'углы', 'радиус', 'radius', 'corners'],
    about: 'углы панелей и кнопок',
    kind: 'number',
    min: 0,
    max: 14,
    unit: 'px',
    read: (s) => s.ui.theme.radius,
    write: (v) => ({ ui: { theme: { radius: Number(v) } } }),
    ai: true,
  },
  mono: {
    title: 'Цифры и время',
    label: 'Моноширинным шрифтом',
    words: ['цифры', 'моноширинный', 'шрифт цифр', 'digits', 'mono'],
    about: 'цифры и время моноширинным шрифтом',
    kind: 'flag',
    read: (s) => s.ui.theme.mono,
    write: (v) => ({ ui: { theme: { mono: v === true } } }),
    ai: true,
  },
}
