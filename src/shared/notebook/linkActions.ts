/**
 * What a link's menu in a note does (its chip or card): copy its address, edit it (the cursor to its start — the
 * link shows as its text), open it in a browser block on the lines under it.
 */

/** The attribute that marks a link drawn in place (a chip's, a card's element), its address as the value. */
export const LINK_ATTR = 'data-link-url'

/** The address a link's «copy» gives: an e-mail — without `mailto:`. */
export const linkAddress = (url: string) => url.replace(/^mailto:/i, '')

/** The hint of a drawn link: what it is, and how a click takes it (`reading` — nothing is edited: a plain click opens). */
export const openHint = (what: string, reading: boolean) => `${what}\n${reading ? 'щелчок — открыть' : 'Ctrl+щелчок — открыть · щелчок — править'}`

/** The link opens in a page (an e-mail does not). */
export const opensInPage = (url: string) => /^https?:\/\//i.test(url)

/** Where the cursor goes to edit a link drawn from `at`: a card starts its line — past the line's indent then. */
export function linkEditPos(at: number, line: { from: number; text: string }): number {
  return at === line.from ? line.from + (line.text.length - line.text.trimStart().length) : at
}

/**
 * A block put under a line: after the line's end, apart from it by a blank line (other Markdown editors want a
 * fence apart from a paragraph); the last line of the note gets a line after the block too (to write on).
 */
export function blockUnderLine(line: { to: number }, isLast: boolean, md: string): { at: number; insert: string } {
  return { at: line.to, insert: `\n\n${md}${isLast ? '\n' : ''}` }
}
