import { toggleCodeBlock } from '../../editor/toolbar/formatEdits'
import type { GeneralCommand } from '../command'

/** A code fence with highlighting: its language picked from the completion list. */
export const command: GeneralCommand = {
  id: 'code',
  safe: true,
  order: 320,
  group: 'text',
  title: 'Код',
  hint: 'Блок кода с подсветкой и форматированием',
  icon: 'code',
  words: ['код', 'code', 'snippet', 'sql', 'json'],
  run: () => ({ kind: 'insertText', text: '```', complete: true }),
  // (from a template: an empty fence, closed)
  preset: () => ({ kind: 'insertBlock', markdown: '```\n\n```' }),
  edit: toggleCodeBlock,
  ai: { none: 'обычная ограда Markdown с языком: ИИ пишет её сам' },
}
