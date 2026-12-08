import { runnableView } from '../../ui/blockView'
import BlockValues from './BlockValues.vue'

/** Another note's values taken in: the note, run first or not, the names it gave. */
export const valuesView = runnableView(BlockValues, ['src', 'path', 'line', 'onChange'], 'value')
