import type { BlockSpec } from '../../domain/blockSpec'
import { fenceOfLang, fixedHeight } from '../detectors'

/** The feed of every chat and discussion (```chatfeed) — put by «@чат» → «Лента чатов», wherever one wants it. */
export const spec: BlockSpec<'chatfeed'> = {
  kind: 'chatfeed',
  ai: { none: 'лента чатов — вид для человека, без настроек' },
  title: 'Лента чатов',
  words: ['лента', 'feed', 'чаты', 'обсуждения'],
  detect: fenceOfLang('chatfeed'),
  estimateHeight: fixedHeight(640),
  rawEditable: true,
}
