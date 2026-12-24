import type { GuideSection } from '@shared/guideText'
import { escapeHtml } from '@shared/html'

/** A section of «Инструкция» and how its text is written (HTML made from the code's own lists). */

/** The help's groups, in the order the list shows them. */
export const HELP_GROUPS = ['Блокнот', 'Чат и ИИ', 'Тестирование'] as const
export type HelpSection = Extract<GuideSection, { html: string }> & { group: (typeof HELP_GROUPS)[number] }
/** Terms and what each is. */
export const list = (items: Array<[string, string]>) => `<dl>${items.map(([t, d]) => `<dt>${escapeHtml(t)}</dt><dd>${escapeHtml(d)}</dd>`).join('')}</dl>`
