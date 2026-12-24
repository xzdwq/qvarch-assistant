/** A run being made ready: why it must not start (stopped, replaced by a newer one), once it must not. */
export interface PendingStart {
  readonly reason: string | undefined
}

/**
 * The runs being made ready (sign-ins read, a page lent) — they have no process to stop yet. A stop is kept with the
 * very run it was meant for: the next run of the same id has a mark of its own.
 */
export class PendingStarts {
  private readonly byId = new Map<string, { reason: string | undefined }>()

  /** A run begins to be made ready; one of the same id still being made ready gives way to it. */
  begin(id: string): PendingStart {
    this.stop(id, 'Перезапущено')
    const start = { reason: undefined }
    this.byId.set(id, start)
    return start
  }
  /** The run of this id being made ready (if any) must not start. */
  stop(id: string, reason: string): void {
    const start = this.byId.get(id)
    if (start) start.reason ??= reason
  }
  /** Every run being made ready must not start (the app closing). */
  stopAll(reason: string): void {
    for (const id of this.byId.keys()) this.stop(id, reason)
  }
  /** The run is over (or never began): its mark goes with it — a newer run's stays. */
  end(id: string, start: PendingStart): void {
    if (this.byId.get(id) === start) this.byId.delete(id)
  }
}
