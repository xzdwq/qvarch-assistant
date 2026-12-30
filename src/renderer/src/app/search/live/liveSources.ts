/// <reference types="vite/client" />
import type { LiveHit, LiveKind } from '@shared/search/liveRows'

/**
 * What the search line asks of its owner as one types and the app's index does not have (the bookmarks, the open tabs,
 * the browser's history: the person's only, never the AI's): `live/<id>.ts`, its `source`. What it finds is a value
 * (`gives`): done with its own action (`does`), or given to the chain being put together.
 */
export interface LiveSource extends Omit<LiveKind, 'id'> {
  order: number
  title: string
  /** The function it lives in: that one named («браузер»), or the search held to it — the source is shown right under it. */
  home?: string
  /** Shown for any words, under everything else. */
  everywhere?: true
  /** No words — what it has to show by itself. */
  find: (query: string) => Promise<LiveHit[]>
}
const FOUND = import.meta.glob<LiveSource>(['./*.ts', '!./liveSources.ts'], { eager: true, import: 'source' })
export const LIVE_SOURCES: ReadonlyArray<LiveSource & { id: string }> = Object.entries(FOUND)
  .map(([file, s]) => ({ ...s, id: file.slice(2, -3) }))
  .sort((a, b) => a.order - b.order)
