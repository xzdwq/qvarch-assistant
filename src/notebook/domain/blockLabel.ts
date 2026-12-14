import { BLOCK_SPECS } from '../blocks/specs'
import type { BlockKind } from './blockSpec'
import { splitFence } from './fence'

/** A component's name as the note's overviews show it (the minimap): its kind's title, its own name after it (`name=`). */
export function blockLabel(kind: BlockKind, src: string): string {
  const title = BLOCK_SPECS[kind].title
  const name = splitFence(src).info.name
  return name ? `${title} · ${name}` : title
}
