import { PRIVATE_BLOCKS } from '../../notebook/kbChunks'
import type { ContextPart } from '../spec/part'
import { WITH_TOOLS } from '../spec/rules'
import { tag } from '../spec/text'

/** The note the chat is in (or — none — the chat is a document of its own), within the size the other parts leave. */

/** A private block whole (its fence and contents). */
const PRIVATE_FENCE = new RegExp(`^(\`\`\`|~~~)\\s*(${PRIVATE_BLOCKS.join('|')})\\b[^\\n]*\\n[\\s\\S]*?^\\1\\s*$`, 'gm')
/** The note's text as the agent reads it: the shared mark off, the chat blocks — a word (the discussion is given apart). */
export function noteForAgent(text: string): string {
  return text
    .replace(/^<!-- qa:shared doc=[0-9a-f-]{36} -->\n?/i, '')
    .replace(PRIVATE_FENCE, '[чат]')
    .trim()
}
/** A long text cut to a size: its headings (an outline) and its start; the rest — by a tool. */
function cutText(text: string, max: number, tools: boolean): string {
  if (text.length <= max) return text
  const outline = text
    .split('\n')
    .filter((l) => /^#{1,6}\s/.test(l))
    .join('\n')
  const head = text.slice(0, Math.max(0, max - outline.length - 200))
  return `${head}\n…\n[Документ длиннее — показано начало${tools ? '; целиком — инструмент doc_read' : ''}]\n\nОглавление:\n${outline}`
}
/** The least the document is given, whatever the rest takes. */
const DOC_MIN = 2000

export const part: ContextPart = {
  tag: 'document',
  side: 'prompt',
  order: 10,
  fills: true,
  rules: [
    { id: 'doc.truth', when: { doc: true }, text: 'Главное — текущий текст <document>: люди его правят; память и прежние сообщения, которые ему противоречат, устарели — верь документу.' },
    { id: 'doc.results', when: { doc: true, access: WITH_TOOLS }, text: 'Итоги и описание работы — в документ чата: длинное — раздел (doc_section), точечно — doc_edit; в ответе — итог и ссылка [[Документ#Раздел]].' },
    {
      id: 'doc.name',
      when: { doc: true, untitledDoc: true, access: WITH_TOOLS },
      text: 'У документа ещё имя по умолчанию (title <document>): когда из разговора и работы ясно, о чём он, — дай ему короткое имя по смыслу (note_move с name); не ясно — не трогай.',
    },
    {
      id: 'app.new-doc',
      when: { surface: 'app', access: WITH_TOOLS, doc: false },
      text: 'Работа останется (тест, описание, отчёт), а документа у чата нет — создай заметку (note_create, в папке проекта) и привяжи к чату (chat_doc); дальше пиши в неё, цель и договорённости — в её память (doc_memory).',
    },
  ],
  say: ({ p, s, rest }) =>
    p.doc
      ? tag('document', cutText(noteForAgent(p.doc.text), Math.max(DOC_MIN, rest), s.access !== 'none') || '(пусто)', { title: p.doc.title, path: p.doc.path })
      : tag('document', 'нет: чат без документа'),
}
