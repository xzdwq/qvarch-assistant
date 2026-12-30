import type { Entry } from '../../../shared/types'
import type { GraphEdge } from '../../../shared/notebook/graph'
import { maskPrivateBlocks } from '../../../shared/notebook/kbChunks'
import { withoutParams } from '../../../shared/things/openText'
import { thingId, type Thing } from '../../../shared/things/thing'
import { thingKind } from '../../../shared/things/things'
import { textEdges } from '../../../notebook/domain/graph/textEdges'
import { wordsOf, type ThingSource } from '../thingSource'

const taskEdge = (task: NonNullable<Entry['task']>): GraphEdge => ({ type: 'mentions', kind: 'jira', name: task.key, label: task.key, line: 0 })

const thingOf = (day: string, e: Entry): Thing => ({
  id: thingId('entry', `${day}/${e.id}`),
  title: e.label.trim() || e.task?.summary || thingKind('entry').title,
  words: wordsOf(e.task?.key, e.task?.summary, withoutParams(maskPrivateBlocks(e.description ?? ''))),
  at: e.start,
  edges: [...(e.task ? [taskEdge(e.task)] : []), ...textEdges(e.description)],
})

/** The blocks of the timeline, a day a batch (read past the store's cache: the index never holds days in memory). */
export const source: ThingSource = {
  batches: (app) => app.store.listDays(),
  read: (app, day) => (app.store.peek(day)?.entries ?? []).map((e) => thingOf(day, e)),
  watch: (app, changed) => app.store.onDirty(changed),
}
