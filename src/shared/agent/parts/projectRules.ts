import { placeRulesText } from '../placeRules'
import type { ContextPart } from '../spec/part'
import { WITH_TOOLS } from '../spec/rules'
import { tag } from '../spec/text'

/** The projects' rules for AI agents found in the chat's folders (AGENTS.md…). */
export const part: ContextPart = {
  tag: 'project-rules',
  side: 'system',
  order: 60,
  rules: [
    { id: 'project.rules', when: { projectRules: true }, text: 'Соблюдай <project-rules> в работе с папками чата. Строка @путь — ссылка на другой файл правил: прочитай его, когда работа его касается.' },
    {
      id: 'project.nested',
      when: { projectRules: true, access: WITH_TOOLS },
      text: 'В подпапках бывают свои AGENTS.md / CLAUDE.md: для файлов подпапки действуют правила ближайшего (fs_find AGENTS.md); правила по темам из списка читай fs_read, когда работа касается темы.',
    },
  ],
  say: ({ p, s }) => (p.placeRules ? tag('project-rules', placeRulesText(p.placeRules, s.access !== 'none')) : ''),
}
