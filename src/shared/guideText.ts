/** The app's guide («Инструкция»): its sections' shape and how a long Markdown guide is cut into them. */

/** A section of the guide: its text as Markdown, or as HTML made from the code's own lists. */
export type GuideSection = {
  id: string
  /** The heading it stands under in the guide's list. */
  group: string
  title: string
  icon: string
} & ({ html: string } | { md: string })

/**
 * A Markdown guide as sections: one a `## heading` (a `##` inside a code fence is code). Text before the first
 * heading goes with the first section.
 */
export function guideChapters(md: string, of: { id: string; group: string; icon: string }): GuideSection[] {
  const out: Array<{ title: string; lines: string[] }> = []
  const before: string[] = []
  let fenced = false
  for (const line of md.split('\n')) {
    if (/^\s*(```|~~~)/.test(line)) fenced = !fenced
    const title = fenced ? undefined : /^## +(.+?)\s*$/.exec(line)?.[1]
    if (title) out.push({ title: title.replace(/`/g, ''), lines: [] })
    else (out.at(-1)?.lines ?? before).push(line)
  }
  if (out[0]) out[0].lines.unshift(...before)
  return out.map((c, i) => ({ id: `${of.id}-${i + 1}`, group: of.group, icon: of.icon, title: c.title, md: c.lines.join('\n').trim() }))
}

const ENTITIES: Record<string, string> = { '&lt;': '<', '&gt;': '>', '&quot;': '"', '&amp;': '&' }
/** What the guide's search looks through: the title and the text, without the markup of HTML. */
function searchText(s: GuideSection): string {
  const text = 'md' in s ? s.md : s.html.replace(/<[^>]+>/g, ' ').replace(/&(?:lt|gt|quot|amp);/g, (e) => ENTITIES[e])
  return `${s.title} ${text}`.toLowerCase()
}
/** The sections a search finds (nothing asked — all). */
export function findGuideSections(all: readonly GuideSection[], query: string): readonly GuideSection[] {
  const q = query.trim().toLowerCase()
  return q ? all.filter((s) => searchText(s).includes(q)) : all
}
