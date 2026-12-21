import { lazyView } from '@renderer/lib/lazyView'
import { runnableView } from '../../ui/blockView'

/** A database query: its rows or its plan. */
export const sqlView = runnableView(lazyView(() => import('./BlockSql.vue')), ['src', 'path', 'line', 'onChange'], 'rows')
