import { LINK_SOURCES } from './linkSources'
import type { LinkPick, LinkSource, LinkSourceView } from './linkSource'

/** How each source finds its things, found by the build: every `linkSources/<id>/view.ts` gives its `view`. */
const FOUND = import.meta.glob<LinkSourceView | undefined>('./*/view.ts', { eager: true, import: 'view' })
const BY_ID = new Map<string, LinkSourceView>()
for (const [file, v] of Object.entries(FOUND)) {
  if (!v) throw new Error(`linkSources: ${file} gives no view`)
  BY_ID.set(file.split('/').at(-2) ?? '', v)
}

/** One source's things for a query: its group. */
export interface LinkGroup {
  source: LinkSource & { id: string }
  picks: LinkPick[]
}

/**
 * Every source's things for a query, a group each in the sources' order (the empty ones left out): asked all at
 * once, a source that fails (not connected) — no group.
 */
export async function findLinks(query: string, limit: number): Promise<LinkGroup[]> {
  const found = await Promise.allSettled(
    LINK_SOURCES.map(async (source) => {
      const view = BY_ID.get(source.id)
      if (!view) throw new Error(`linkSources: no view for «${source.id}» (linkSources/${source.id}/view.ts)`)
      return { source, picks: (await view.find(query, limit)).slice(0, limit) }
    }),
  )
  return found.flatMap((r) => (r.status === 'fulfilled' && r.value.picks.length ? [r.value] : []))
}
