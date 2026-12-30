import { thingId } from '../../../shared/things/thing'
import { ALL, type ThingSource } from '../thingSource'

/** The chats by their titles (their messages are never read here); what they are tied to — the notes linking to them. */
export const source: ThingSource = {
  batches: () => [ALL],
  read: (app) => app.chats.list().map((c) => ({ id: thingId('chat', c.id), title: c.title, words: '', at: c.at, edges: [] })),
  watch: (app, changed) => app.chats.onChange(() => changed(ALL)),
}
