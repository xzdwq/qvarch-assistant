/**
 * The colours of a request's text (the .http format): the method — or none, the address alone (`wss://…`, `https://…`,
 * `{{base}}/items`) —, the address with its parameters laid out under it, the headers; comments on top. A line at a
 * time, as CodeMirror's stream languages read. An answer's text (`HTTP/1.1 200 OK`) is read too.
 */

/** What is read of CodeMirror's line (its StringStream). */
export interface LineStream {
  sol(): boolean
  eol(): boolean
  peek(): string | undefined
  eatSpace(): boolean
  match(pattern: RegExp): unknown
  skipToEnd(): void
}
const HTTP_PARTS = ['start', 'address', 'under', 'status', 'headers', 'body'] as const
/** Where in the request the reading is. */
export interface HttpSyntaxState {
  part: (typeof HTTP_PARTS)[number]
}
const COMMENT = /^(#|\/\/).*/
const VERSION = /^HTTP\/[\d.]+/i

function restOf(s: LineStream, token: string | null): string | null {
  s.skipToEnd()
  return token
}
/** The address's next piece (a {{ value }} may have spaces inside). */
function address(s: LineStream): string | null {
  if (s.eatSpace()) return null
  if (s.match(/^HTTP\/[\d.]+\s*$/i)) return 'keyword'
  s.match(/^(\{\{.*?\}\}|\S)+/)
  return 'string.special'
}
function header(s: LineStream): string | null {
  if (s.sol()) {
    if (s.match(COMMENT)) return 'comment'
    return s.match(/^\s*[^:\s]+\s*:/) ? 'atom' : restOf(s, 'error')
  }
  return restOf(s, 'string')
}
/** How each part of the request reads its next piece. */
const READERS: Record<HttpSyntaxState['part'], (s: LineStream, st: HttpSyntaxState) => string | null> = {
  start(s, st) {
    if (s.eatSpace()) return null
    if (s.match(COMMENT)) return 'comment'
    if (s.match(VERSION)) return (st.part = 'status'), 'keyword'
    st.part = 'address'
    // (a word and a space — the method; else the address stands alone)
    return s.match(/^[A-Za-z]+(?=\s)/) ? 'keyword' : address(s)
  },
  address(s, st) {
    // (the next line: the address is over — its parameters, or the headers)
    return s.sol() ? ((st.part = 'under'), READERS.under(s, st)) : address(s)
  },
  under(s, st) {
    if (s.sol() && !s.match(/^\s+(?=[?&])/)) return (st.part = 'headers'), header(s)
    return restOf(s, 'string.special')
  },
  status(s, st) {
    if (s.sol()) return (st.part = 'headers'), header(s)
    if (s.eatSpace()) return null
    if (s.match(/^[123]\d\d\b/)) return 'atom'
    return s.match(/^\d+/) ? 'error' : restOf(s, null)
  },
  headers: header,
  body: (s) => restOf(s, null),
}

export const httpSyntax = {
  name: 'http',
  startState: (): HttpSyntaxState => ({ part: 'start' }),
  token: (s: LineStream, st: HttpSyntaxState): string | null => READERS[st.part](s, st),
  blankLine(st: HttpSyntaxState): void {
    // (blank lines before the request are not its end)
    if (st.part !== 'start') st.part = 'body'
  },
}
