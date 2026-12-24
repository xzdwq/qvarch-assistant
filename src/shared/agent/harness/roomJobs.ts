/** A job going on in a room; `stale` — its run was stopped or taken away: nothing of it is wanted any more. */
export interface RoomJob {
  readonly stale: boolean
}
interface Going<N> {
  stale: boolean
  /** Asked while a stale one was still finishing: started after it. */
  next?: N
}

/**
 * The harness's work by rooms: one job (a turn, the checks) at a time in each. A job dropped (its run stopped, closed)
 * may take a while to finish: what it ends with is ignored, and what is asked meanwhile waits for its end.
 */
export class RoomJobs<N, E> {
  private readonly going = new Map<string, Going<N>>()
  constructor(
    private readonly o: {
      start: (room: string, next: N, job: RoomJob) => Promise<E>
      /** A job ended, its run still the one it was started for. */
      ended: (room: string, e: E) => void
      /** The rooms at work changed. */
      changed?: (rooms: string[]) => void
    },
  ) {}
  /** Work started in a room (one going on there already — not a second one). */
  run(room: string, next: N): void {
    const was = this.going.get(room)
    if (was) {
      if (was.stale) was.next = next
      return
    }
    const job: Going<N> = { stale: false }
    this.going.set(room, job)
    this.tell()
    void this.o
      .start(room, next, job)
      .then(
        (e) => ({ e }),
        () => undefined,
      )
      .then((end) => {
        this.going.delete(room)
        this.tell()
        if (!job.stale) {
          if (end) this.o.ended(room, end.e)
        } else if (job.next !== undefined) this.run(room, job.next)
      })
  }
  /** The room's run is over or another one: what its job ends with — ignored; what waited — forgotten. */
  drop(room: string): void {
    const job = this.going.get(room)
    if (!job) return
    job.stale = true
    job.next = undefined
  }
  private tell(): void {
    this.o.changed?.([...this.going.keys()])
  }
}
