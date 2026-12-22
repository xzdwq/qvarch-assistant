import type { ContextPart } from '../spec/part'
import { WITH_TOOLS } from '../spec/rules'
import { tag } from '../spec/text'

/** The catalog of how-tos (title and what for), read in full on demand; a harness turn has its own, in the plan only. */
export const part: ContextPart = {
  tag: 'guides',
  side: 'system',
  order: 40,
  rules: [{ id: 'app.guides', when: { surface: 'app', guides: true, access: WITH_TOOLS, harness: false }, text: 'Задача похожа на одну из <guides> — сначала прочитай её инструкцию: harness_guides_read.' }],
  say: ({ p, s }) => (s.surface === 'app' && !p.harness && p.guides ? tag('guides', p.guides) : ''),
}
