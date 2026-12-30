import { thingId } from '@shared/things/thing'

/** What a task is about, by its key ('' — the app does not know it). */
export async function taskSummary(key: string): Promise<string> {
  const title = (await window.qa.appKnown([thingId('task', key)])).things[0]?.title
  return title?.replace(key, '').trim() ?? ''
}
