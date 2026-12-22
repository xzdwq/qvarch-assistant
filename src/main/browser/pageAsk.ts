import type { WebContents } from 'electron'
import { browserId } from '../../shared/browser'

/**
 * Questions to a browser's page (its preload) and their answers, matched by id: the inspector's commands, a look, an
 * AI agent's commands — each part has its own, sending on its own channel. Only the page asked may answer; none in
 * time — null.
 */
export class PageAsk<C> {
  private waiting = new Map<string, { wc: WebContents; done: (v: unknown) => void; timer: NodeJS.Timeout }>()

  constructor(
    /** The question sent to the page on the part's channel. */
    private readonly send: (wc: WebContents, id: string, cmd: C) => void,
    /** A page that does not answer in this time is taken as having nothing to say, ms. */
    private readonly answerMs: number,
  ) {}

  ask<T>(wc: WebContents, cmd: C, ms = this.answerMs): Promise<T | null> {
    const id = browserId()
    return new Promise((done) => {
      const timer = setTimeout(() => this.settle(id, null), ms)
      this.waiting.set(id, { wc, done: done as (v: unknown) => void, timer })
      this.send(wc, id, cmd)
    })
  }
  /** A page's answer (only the page asked may answer its question). */
  reply(from: WebContents, id: unknown, answer: unknown): void {
    const w = this.waiting.get(String(id))
    if (w && w.wc === from) this.settle(String(id), answer)
  }
  private settle(id: string, answer: unknown): void {
    const w = this.waiting.get(id)
    if (!w) return
    this.waiting.delete(id)
    clearTimeout(w.timer)
    w.done(answer ?? null)
  }
}
