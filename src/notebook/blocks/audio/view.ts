import { lazyView } from '@renderer/lib/lazyView'
import { blockView } from '../../ui/blockView'

/** A recording: its player, transcription, deletion. */
export const audioView = blockView(lazyView(() => import('./BlockAudio.vue')), ['src', 'onTranscribe', 'onDropAudio'])
