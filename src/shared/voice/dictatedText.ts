import { joinPhrase, spaced } from './dictation'

/**
 * One dictation's text in its field. The phrases go in as they are said, but the rules are about the whole of it («no
 * full stop at the end», «a small first letter»): each time the whole is made anew and only what it got is put in — the
 * full stop a phrase ended without comes with the next one.
 */
export class DictatedText {
  /** what is said and what is in the field, since the person last changed the field */
  private put = { said: '', shown: '' }
  private next = this.put

  constructor(private readonly format: (text: string) => string) {}

  /** What to insert for a phrase; `before` — the character left of the caret now. It counts once `taken`. */
  add(before: string, phrase: string): string {
    const { said, shown } = this.put
    if (!this.goesOn(before)) {
      const first = this.format(joinPhrase('', phrase))
      this.next = { said: joinPhrase('', phrase), shown: first }
      return spaced(before, first)
    }
    const all = said + joinPhrase(said.slice(-1), phrase)
    const made = this.format(all)
    // (a rule changed what is already in the field: that stays, the phrase is made on its own)
    const more = made.startsWith(shown) ? made.slice(shown.length) : spaced(shown.slice(-1), this.format(joinPhrase('', phrase)))
    this.next = { said: all, shown: shown + more }
    return more
  }
  /** The insert went well. */
  taken(): void {
    this.put = this.next
  }
  /** The caret still stands after the text put in (else something was typed, or it was moved: a new beginning). */
  private goesOn(before: string): boolean {
    const end = this.put.shown.slice(-1)
    // (at the start of a line some editors see nothing before the caret)
    return !!end && (before === end || (end === '\n' && !before))
  }
}
