import { blockView } from '../../ui/blockView'
import BlockChat from './BlockChat.vue'

/** A chat shown live: its messages and the input; in a note (its path) — another chat or a new one picked. */
export const view = blockView(BlockChat, ['src', 'path', 'onChange'])
