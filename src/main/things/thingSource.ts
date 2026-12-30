import type { HttpClient } from '../http'
import type { Jira } from '../jira'
import type { Store } from '../store'
import type { ChatTitles } from '../transport/chatTitles'
import type { Thing } from '../../shared/things/thing'

/** What the sources take of the app (AppContext has it all). */
export interface ThingHost {
  store: Pick<Store, 'listDays' | 'peek' | 'tasks' | 'onDirty' | 'onTasks'>
  jira: Pick<Jira, 'all' | 'onIssues'>
  http: Pick<HttpClient, 'load' | 'onSaved'>
  chats: Pick<ChatTitles, 'list' | 'onChange'>
}

/**
 * Where a kind's things come from (`sources/<kind>.ts` gives `source`): in batches — a part of the data that is read
 * and replaced as one (a day, a file). Reading changes nothing; nothing secret goes into a thing.
 */
export interface ThingSource {
  /** Every batch there is now. */
  batches(app: ThingHost): string[]
  read(app: ThingHost, batch: string): Thing[]
  /** Calls `changed` with a batch changed. */
  watch(app: ThingHost, changed: (batch: string) => void): void
}
/** The batch of a kind kept whole. */
export const ALL = 'all'

/** A thing's words are at most this long (a dump pasted into a description is not a name to find by). */
const WORDS_MAX = 2000
/** The words a thing is found by beside its title (the empty ones left out). */
export const wordsOf = (...parts: Array<string | undefined>): string => parts.filter(Boolean).join(' ').slice(0, WORDS_MAX)
