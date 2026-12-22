import type { ChatDocsSaid } from '../contextPack'
import type { ContextPart } from '../spec/part'
import { WITH_TOOLS } from '../spec/rules'
import { tag } from '../spec/text'

/** The chat has documents besides its own. */
export const hasChatDocs = (c: ChatDocsSaid | undefined): c is ChatDocsSaid => !!c && (!!c.docs.length || !!c.folders.length)

/** The chat's other documents and its folders with their notes. */
export const part: ContextPart = {
  tag: 'chat-docs',
  side: 'prompt',
  order: 40,
  rules: [{ id: 'chat.docs', when: { chatDocs: true, access: WITH_TOOLS }, text: 'Документы и папки чата из <chat-docs> читай note_read по пути, когда они нужны.' }],
  say: ({ p }) => {
    const c = p.chatDocs
    if (!hasChatDocs(c)) return ''
    const docs = c.docs.length ? [`Ещё документы чата: ${c.docs.join(', ')}`] : []
    const folders = c.folders.map((f) => `Папка чата «${f.path}»: ${f.notes.length ? f.notes.join(', ') : 'заметок нет'}`)
    return tag('chat-docs', [...docs, ...folders].join('\n'))
  },
}
