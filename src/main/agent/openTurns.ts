import { openTurnOf, type OpenTurn } from '../../shared/agent/openTurn'
import { readJsonFile, writeJsonQuietly } from '../fsAtomic'

/**
 * The agents' turns going on, on disk (data/agent-open-turns.json): begun, the step each is taking, ended. What the
 * last run left there — turns the app's closing cut — is read once at start and given to the window once.
 */
export class OpenTurns {
  private readonly open = new Map<string, OpenTurn>()
  private previous: OpenTurn[]
  private closed = false

  constructor(private readonly file: string) {
    const d = readJsonFile<{ turns?: unknown[] }>(file)
    this.previous = Array.isArray(d?.turns) ? d.turns.map(openTurnOf).filter((t): t is OpenTurn => !!t) : []
    this.save()
  }

  begin(t: Omit<OpenTurn, 'tool'>): void {
    this.open.set(t.turn, { ...t })
    this.save()
  }
  /**
   * The step a turn is about to take (said before the tool runs: the app may close during it). Written synchronously —
   * the record must be on disk before the tool starts; the same tool again changes nothing on disk, so not rewritten.
   */
  step(turn: string, tool: string): void {
    const t = this.open.get(turn)
    if (!t || t.tool === tool) return
    t.tool = tool
    this.save()
  }
  end(turn: string): void {
    if (this.open.delete(turn)) this.save()
  }
  /** The turns the last run left unfinished (once: the next call — none). */
  leftOver(): OpenTurn[] {
    const out = this.previous
    this.previous = []
    return out
  }

  /** The app closing: the file stays as it is now (the turns the closing stops are cut, not ended). */
  close(): void {
    this.closed = true
  }

  private save(): void {
    if (!this.closed) writeJsonQuietly(this.file, { turns: [...this.open.values()] })
  }
}
