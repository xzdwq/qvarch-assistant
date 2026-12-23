import { isRunnableKind, type BlockKind, type RunnableKind } from '@nb/blocks/specs'
import type { BlockView, RunnableBlockView } from './blockView'

/** The views, found by the build: every `blocks/<kind>/view.ts` gives its `view` (its folder names the kind). */
const FOUND = import.meta.glob<BlockView | undefined>('../blocks/*/view.ts', { eager: true, import: 'view' })
const kindOfFile = (file: string) => file.split('/').at(-2) ?? ''
const BY_KIND = new Map<string, BlockView>()
for (const [file, v] of Object.entries(FOUND)) {
  const kind = kindOfFile(file)
  if (!v) throw new Error(`blocks: ${file} gives no view`)
  if (isRunnableKind(kind) && !('passResult' in v)) throw new Error(`blocks: «${kind}» runs — its view is a runnableView`)
  BY_KIND.set(kind, v)
}

/** A kind's view. */
export function blockViewOf(kind: BlockKind): BlockView {
  const v = BY_KIND.get(kind)
  if (!v) throw new Error(`blocks: no view for «${kind}» (blocks/${kind}/view.ts)`)
  return v
}
/** A runnable kind's view: also how its pass's result is shown. */
export const runnableViewOf = (kind: RunnableKind): RunnableBlockView => blockViewOf(kind) as RunnableBlockView
