import { LINK_GUIDE } from '../../notebook/links'
import type { ContextPart } from '../spec/part'
import { WITH_TOOLS } from '../spec/rules'
import { listLines, tag } from '../spec/text'

/** The link formats the app opens (the rules point to it). */
export const linkFormatsText = (): string => tag('link-formats', listLines(Object.values(LINK_GUIDE)))

export const part: ContextPart = {
  tag: 'link-formats',
  side: 'system',
  order: 10,
  rules: [{ id: 'links.format', when: { access: WITH_TOOLS }, text: 'Ссылки пиши в форматах из <link-formats> — так приложение их открывает.' }],
  say: ({ s }) => (s.access !== 'none' ? linkFormatsText() : ''),
}
