import { SSH_NEEDS, type SecretAsk, type SecretGiven } from '../../shared/ssh/api'

/** A connection that cannot go on until the person types something: what, and for which session. */
export class SecretNeeded extends Error {
  /** The one tried already (private: it never gets into a log with the error). */
  readonly #tried: string | undefined

  constructor(
    readonly ask: SecretAsk,
    tried?: string,
  ) {
    super(`${SSH_NEEDS[ask.kind]}: ${ask.reason}`)
    this.#tried = tried
  }
  /** Among the given ones there is one for it that was not tried. */
  answeredBy(given: readonly SecretGiven[]): boolean {
    const g = given.find((x) => x.sessionId === this.ask.sessionId && x.kind === this.ask.kind)
    return !!g && g.value !== this.#tried
  }
}
