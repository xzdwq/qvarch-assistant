import { StringStream } from '@codemirror/language'
import { describe, expect, it } from 'vitest'
import { httpSyntax } from '../src/shared/httpSyntax'

/** The text's pieces with their colours, blank ones left out. */
function read(text: string): string[] {
  const st = httpSyntax.startState()
  const out: string[] = []
  for (const line of text.split('\n')) {
    if (!line) {
      httpSyntax.blankLine(st)
      continue
    }
    const s = new StringStream(line, 2, 2)
    while (!s.eol()) {
      s.start = s.pos
      const token = httpSyntax.token(s, st)
      if (s.pos === s.start) throw new Error(`stuck at ${line}:${s.pos}`)
      if (s.current().trim()) out.push(`${token}:${s.current().trim()}`)
    }
  }
  return out
}

describe('a request’s colours', () => {
  it('an address with no method — a WebSocket, a site, a value', () => {
    for (const url of ['wss://x.test/feed?a=1', 'ws://localhost:80', 'https://x.test', '{{ base url }}/items']) expect(read(`${url}\nX-Key: 1`)).toEqual([`string.special:${url}`, 'atom:X-Key:', 'string:1'])
  })
  it('a method, the version, headers, the body', () => {
    expect(read('POST https://x.test/a HTTP/1.1\nAccept: a:b\n\n{"a": 1}\nB: 2')).toEqual(['keyword:POST', 'string.special:https://x.test/a', 'keyword:HTTP/1.1', 'atom:Accept:', 'string:a:b', 'null:{"a": 1}', 'null:B: 2'])
    expect(read('get wss://x.test')).toEqual(['keyword:get', 'string.special:wss://x.test'])
  })
  it('comments and blank lines on top, parameters under the address, a comment among the headers', () => {
    expect(read('# one\n\n// two\nGET https://x.test\n  ?a=1\n  &b={{ x }}\nA: 1\n# off: 2\nwrong')).toEqual(['comment:# one', 'comment:// two', 'keyword:GET', 'string.special:https://x.test', 'string.special:?a=1', 'string.special:&b={{ x }}', 'atom:A:', 'string:1', 'comment:# off: 2', 'error:wrong'])
  })
  it('an answer’s text', () => {
    expect(read('HTTP/1.1 200 OK\nA: 1')).toEqual(['keyword:HTTP/1.1', 'atom:200', 'null:OK', 'atom:A:', 'string:1'])
    expect(read('HTTP/2 502 Bad')[1]).toBe('error:502')
  })
})
