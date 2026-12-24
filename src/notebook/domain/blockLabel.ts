import { blockSpec } from '../blocks/specs'
import type { BlockKind } from './blockSpec'
import { splitFence } from './fence'

/** A component's name as the note's overviews show it (the minimap): its kind's title, its own name after it (`name=`). */
export function blockLabel(kind: BlockKind, src: string): string {
  const title = blockSpec(kind).title
  const name = splitFence(src).info.name
  return name ? `${title} · ${name}` : title
}

/** A component's text as it is seen (copied from the reading mode): the kind's own words, else a fence's body (one that hides its values — nothing). */
export function shownTextOf(kind: BlockKind, src: string): string {
  const own = blockSpec(kind).shownText
  if (own) return own(src)
  if (!/^(`{3,}|~{3,})/.test(src)) return ''
  const { info, body } = splitFence(src)
  return info.hide ? '' : body
}
