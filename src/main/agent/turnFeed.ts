import type { ModelTrace } from '../../shared/agent/agentLoop'
import { workItem, type WorkItem } from '../../shared/agent/workFeed'
import type { RemoteTool, RemoteToolBegun } from './sessions/harnessSession'

/**
 * A turn's work told to the window as it goes: the model's reasoning and words, each tool as it begins and as it ends —
 * one way for every provider (our loop's tools, Claude Code's own, a harness's elsewhere).
 */
export class TurnFeed {
  private next = 0
  /** The tools of an AI's own going on, by their call. */
  private readonly remotes = new Map<string, (result: string, failed: boolean) => void>()
  constructor(private readonly tell: (item: WorkItem) => void) {}

  private say(item: WorkItem): void {
    this.tell(workItem(item))
  }
  /** A step of the model ended (its words with no tool after them are the answer: the chat gets it as a message). */
  model(m: ModelTrace): void {
    if (m.thought) this.say({ id: this.next++, kind: 'thought', state: 'ok', text: m.thought, ms: m.ms })
    if (m.text && m.calls) this.say({ id: this.next++, kind: 'words', state: 'ok', text: m.text })
  }
  /** A tool begun: what to call when it ends. */
  tool(name: string, args: string): (result: string, failed: boolean) => void {
    const id = this.next++
    const t0 = Date.now()
    this.say({ id, kind: 'tool', state: 'run', tool: name, text: args })
    return (result, failed) => this.say({ id, kind: 'tool', state: failed ? 'fail' : 'ok', tool: name, text: args, result, ms: Date.now() - t0 })
  }
  /** A tool of the AI's own begun, and ended (one told only as it ended — shown whole at once). */
  remoteBegun(t: RemoteToolBegun): void {
    this.remotes.set(t.key, this.tool(t.name, t.args ?? ''))
  }
  remoteEnded(t: RemoteTool): void {
    const end = t.key === undefined ? undefined : this.remotes.get(t.key)
    if (t.key !== undefined) this.remotes.delete(t.key)
    if (end) end(t.result ?? '', !!t.failed)
    else this.say({ id: this.next++, kind: 'tool', state: t.failed ? 'fail' : 'ok', tool: t.name, text: t.args ?? '', result: t.result ?? '', ms: t.ms })
  }
}
