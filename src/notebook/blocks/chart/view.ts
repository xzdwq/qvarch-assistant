import { lazyView } from '@renderer/lib/lazyView'
import { blockView } from '../../ui/blockView'

/** A chart and its data table. */
export const chartView = blockView(lazyView(() => import('./BlockChart.vue')), ['src', 'autofocus', 'onChange'])
