import type { AppSection } from '../appSections'

/**
 * One area of the window: its section, the section's name, what is open there — in words for the agent, said by the
 * section's own module (`view.ts` `open`; none — nothing to say).
 */
export interface AreaSnapshot {
  section: AppSection
  label: string
  open?: string
}

/**
 * Where the person is in the app now, as an agent is told of it: the main area; the window split — the split's area
 * too (another section beside it), and which of the two the person works in (`at` — the split's, else the main one).
 */
export type AppContextSnapshot = AreaSnapshot & { split?: AreaSnapshot; at?: 'split' }

/** The areas on screen (the main one first). */
export const areasOf = (s: AppContextSnapshot): AreaSnapshot[] => [s, ...(s.split ? [s.split] : [])]
/** A section is on screen in either area. */
export const shows = (s: AppContextSnapshot, section: AppSection): boolean => areasOf(s).some((a) => a.section === section)

const TEXT_MAX = 900
/** A text cut to a size (an ellipsis at the end): the sections' words about what is open stay short. */
export const cutLine = (s: string, max: number): string => (s.length > max ? `${s.slice(0, max - 1)}…` : s)

/** Where the person is, as the agent reads it (`<app-context>`). */
export function appContextText(s: AppContextSnapshot): string {
  const area = (a: AreaSnapshot) => `«${a.label}»${a.open ? `: ${a.open}` : ''}`
  const said = s.split
    ? `Окно разделено на две области. Основная — раздел ${area(s)}. Вторая (сплит) — раздел ${area(s.split)}. Пользователь сейчас работает в разделе «${(s.at === 'split' ? s.split : s).label}»; обе области на экране.`
    : `Пользователь сейчас в разделе ${area(s)}.`
  return `<app-context>${cutLine(said,TEXT_MAX - '<app-context></app-context>'.length)}</app-context>`
}

/** The same place (nothing to tell the agent anew). */
export const sameContext = (a?: AppContextSnapshot, b?: AppContextSnapshot): boolean => !!a && !!b && JSON.stringify(a) === JSON.stringify(b)
/** The section the person works in now (the window split — the one they are in). */
export const sectionNow = (s: AppContextSnapshot): AppSection => (s.at === 'split' && s.split ? s.split : s).section
