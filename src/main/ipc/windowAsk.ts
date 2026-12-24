import { randomUUID } from 'node:crypto'

interface Pending {
  ok: (v: unknown) => void
  fail: (e: Error) => void
  timer: NodeJS.Timeout
  /** Asked of a window that comes later or is loaded anew (askKept). */
  again?: () => boolean
}

/**
 * Asking a window to do something (the notes, the chats live there) and waiting for its answer: the ask goes as an
 * event with its id, the window answers by that id (`settle`); no window — refused; no answer in time — failed.
 */
export class WindowAsk {
  private readonly pending = new Map<string, Pending>()
  /** `send` — the ask sent to the window (false — no window to ask). */
  constructor(
    private readonly send: (id: string, op: string, args: Record<string, unknown>) => boolean,
    private readonly closed: string,
  ) {}

  ask<T>(op: string, args: Record<string, unknown>, timeoutMs = 60_000): Promise<T> {
    return new Promise<T>((ok, fail) => {
      const id = this.wait(ok as (v: unknown) => void, fail, timeoutMs)
      if (!this.send(id, op, args)) this.settle(id, false, this.closed)
    })
  }
  /**
   * Something a person answers when they come to it: no window yet — it waits for one, a window loaded anew is asked
   * again (`windowReady`); `signal` — nobody waits for the answer any more.
   */
  askKept<T>(op: string, args: Record<string, unknown>, timeoutMs: number, signal?: AbortSignal): Promise<T> {
    return new Promise<T>((ok, fail) => {
      const id = this.wait(ok as (v: unknown) => void, fail, timeoutMs, () => this.send(id, op, args))
      signal?.addEventListener('abort', () => this.settle(id, false, 'Вопрос остановлен'), { once: true })
      this.send(id, op, args)
    })
  }
  /** The window listens now (opened, loaded anew): what is kept for the person is asked of it. */
  windowReady(): void {
    for (const p of [...this.pending.values()]) p.again?.()
  }
  /** The window's answer. */
  settle(id: string, ok: boolean, value: unknown): void {
    const p = this.pending.get(id)
    if (!p) return
    this.pending.delete(id)
    clearTimeout(p.timer)
    if (ok) p.ok(value)
    else p.fail(new Error(String(value)))
  }
  private wait(ok: Pending['ok'], fail: Pending['fail'], timeoutMs: number, again?: Pending['again']): string {
    const id = randomUUID()
    const timer = setTimeout(() => this.settle(id, false, 'Окно Qvarch не ответило'), timeoutMs)
    this.pending.set(id, { ok, fail, timer, again })
    return id
  }
}
