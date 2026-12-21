import { lazyView } from '@renderer/lib/lazyView'
import { blockView } from '../../ui/blockView'

/** A Mermaid diagram and its source. */
export const mermaidView = blockView(lazyView(() => import('./BlockMermaid.vue')), ['src', 'autofocus', 'onChange'])
