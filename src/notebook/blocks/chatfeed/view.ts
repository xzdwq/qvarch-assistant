import { lazyView } from '@renderer/lib/lazyView'
import { blockView } from '../../ui/blockView'

/** Every chat and discussion: the list, the one picked; its height kept in the block. */
export const chatfeedView = blockView(lazyView(() => import('./BlockChatFeed.vue')), ['src', 'onChange'])
