import { waitAfter } from '../../shared/safe/safe'
import { readJsonFile, writeJsonAtomic } from '../fsAtomic'

/** Wrong PINs in a row, by what they were tried on — kept on the disk: a restart does not give new tries. */
type Tries = Record<string, { fails: number; at: number }>

/** The tries of a PIN: counted for each lock (a document's own PIN, the safe's one), a wait after several wrong ones. */
export class SafeTries {
  constructor(
    private readonly file: string,
    private readonly now: () => number,
  ) {}

  private read(): Tries {
    return readJsonFile<Tries>(this.file) ?? {}
  }
  private waitLeft(lock: string): number {
    const t = this.read()[lock]
    if (!t) return 0
    const wait = waitAfter(t.fails)
    // (the clock set back: the wait is never longer than it was)
    return Math.min(wait, t.at + wait - this.now())
  }
  /** What the PIN opened; wrong (nothing opened), or tried too soon — an error. */
  open<T>(lock: string, tryIt: () => T | undefined): T {
    const wait = this.waitLeft(lock)
    if (wait > 0) throw new Error(`Слишком много неверных попыток. Следующая — через ${Math.ceil(wait / 1000)} с`)
    // (counted before it is checked: the app killed in between gives no free try)
    const tries = this.read()
    const fails = (tries[lock]?.fails ?? 0) + 1
    writeJsonAtomic(this.file, { ...tries, [lock]: { fails, at: this.now() } })
    const got = tryIt()
    if (got === undefined) {
      const next = waitAfter(fails)
      throw new Error(next ? `Неверный ПИН. Следующая попытка — через ${Math.ceil(next / 1000)} с` : 'Неверный ПИН')
    }
    const { [lock]: _done, ...rest } = this.read()
    writeJsonAtomic(this.file, rest)
    return got
  }
}
