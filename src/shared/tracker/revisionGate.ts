/**
 * Live messages of a thing with a revision (a day, all the days): one that brings the revision already taken changed
 * nothing and is skipped. `reset()` after the thing was read another way (a reply may be older than the last message
 * taken: the next message is taken again).
 */
export class RevisionGate {
  private taken: { key: string; rev: number } | undefined

  /** Is this the revision already taken (then skip it)? Otherwise it is taken now. */
  seen(key: string, rev: number): boolean {
    if (this.taken?.key === key && this.taken.rev === rev) return true
    this.taken = { key, rev }
    return false
  }
  reset(): void {
    this.taken = undefined
  }
}
