/**
 * What «@» in a chat's input offers: the room's members (people, agents), the notebook's notes, the folders of the
 * computer pinned for the agent. Each kind — how it is found and what goes into the text (the agent reads a note by
 * its `[[link]]`, a folder or file by its path).
 */

export const MENTION_KINDS = ['member', 'note', 'place'] as const
export type MentionKind = (typeof MENTION_KINDS)[number]

/** One thing «@» may put in. */
export interface MentionItem {
  kind: MentionKind
  /** Unique within its kind. */
  id: string
  label: string
  /** A second line in short: a note's folder, a folder's path. */
  hint?: string
}

/** Each kind's: how many it shows at most, whether a name must start as typed (else — contain it), its text. */
export const MENTION_KIND_RULES: Record<MentionKind, { max: number; prefix: boolean; text: (i: MentionItem) => string }> = {
  member: { max: 6, prefix: true, text: (i) => `@${i.label} ` },
  note: { max: 6, prefix: false, text: (i) => `[[${i.label}]] ` },
  place: { max: 4, prefix: false, text: (i) => (/\s/.test(i.id) ? `"${i.id}" ` : `${i.id} `) },
}

/** A kind's items matching what is typed after «@»: those starting with it first, then those containing it. */
export function mentionMatches(kind: MentionKind, items: readonly MentionItem[], query: string): MentionItem[] {
  const q = query.toLowerCase()
  const rule = MENTION_KIND_RULES[kind]
  const starts: MentionItem[] = []
  const has: MentionItem[] = []
  for (const i of items) {
    const l = i.label.toLowerCase()
    if (l.startsWith(q)) starts.push(i)
    else if (!rule.prefix && q && l.includes(q)) has.push(i)
    if (starts.length >= rule.max) break
  }
  return [...starts, ...has].slice(0, rule.max)
}

/** A note path as «@» shows it: its title, its folder as the hint. */
export function noteMention(path: string): MentionItem {
  const parts = path.split('/')
  const label = (parts.pop() ?? path).replace(/\.md$/i, '')
  return { kind: 'note', id: path, label, ...(parts.length ? { hint: parts.join('/') } : {}) }
}
