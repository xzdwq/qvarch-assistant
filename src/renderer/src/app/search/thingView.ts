import type { ThingHit } from '@shared/things/thing'

/** How a kind of the app's things opens in the window (`things/<kind>.ts`, its `view`). */
export interface ThingView {
  /** Answers `false` — it has no screen: the search is held to it instead. */
  open: (key: string, hit: ThingHit) => unknown
  /** Where it is, at the end of its row (a note's folder). */
  where?: (key: string, hit: ThingHit) => string
}
/** The folder of a notebook's file. */
export const folderOf = (path: string): string => path.split('/').slice(0, -1).join(' / ')
