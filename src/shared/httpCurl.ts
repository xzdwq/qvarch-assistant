import { graphqlOfJson } from './graphql/document'
import { HTTP_METHODS, kv, newRequest, type HttpKV, type HttpMethod, type HttpRequest } from './http'
import { jsonBodyError } from './httpCollection'

/**
 * A cURL command (as copied from the browser's DevTools, a guide, a terminal — bash, cmd or PowerShell quoting) into
 * a request. What could not be carried (a file, a flag with no meaning here) is told.
 */
export const isCurl = (text: string): boolean => /^\s*(?:\$\s+)?curl(?:\.exe)?\s/i.test(text)
export interface CurlImport {
  request: HttpRequest
  notes: string[]
}

// ---------- the words of the command line ----------
const ESCAPES: Record<string, string> = { n: '\n', r: '\r', t: '\t', b: '\b', f: '\f', v: '\v', a: '\x07', e: '\x1b', '0': '\0' }
/** cmd's carets and PowerShell's backticks taken away: what is left reads as bash. */
function plainShell(text: string): string {
  const s = text.replace(/\r\n?/g, '\n')
  // (DevTools for cmd: a new line inside a value is «^» and two line ends)
  if (/\^["\n]/.test(s)) return s.replace(/\^\n\n/g, '\u0001').replace(/\^\n/g, ' ').replace(/\^([\s\S])/g, '$1').replaceAll('\u0001', '\n')
  return s.replace(/`\n/g, ' ')
}
/** The command's words; an operator (| ; > &&) ends it. */
export function shellWords(text: string): string[] {
  const s = plainShell(text)
  const words: string[] = []
  let word: string | undefined
  let i = 0
  const add = (c: string) => (word = (word ?? '') + c)
  /** `$'…'`: escapes read as in C. */
  const ansi = () => {
    for (i += 2; i < s.length && s[i] !== "'"; i++) {
      if (s[i] !== '\\') {
        add(s[i])
        continue
      }
      const code = /^(?:x([\da-f]{1,2})|u([\da-f]{1,4}))/i.exec(s.slice(i + 1))
      if (code) {
        add(String.fromCharCode(parseInt(code[1] ?? code[2], 16)))
        i += code[0].length
      } else {
        i++
        add(ESCAPES[s[i]] ?? s[i] ?? '')
      }
    }
  }
  const single = () => {
    const end = s.indexOf("'", i + 1)
    add(s.slice(i + 1, end < 0 ? s.length : end))
    i = end < 0 ? s.length : end
  }
  const double = () => {
    for (i++; i < s.length && s[i] !== '"'; i++) {
      if (s[i] === '\\' && '"\\$`\n'.includes(s[i + 1] ?? '')) {
        i++
        if (s[i] !== '\n') add(s[i])
      } else add(s[i])
    }
  }
  for (; i < s.length; i++) {
    const c = s[i]
    if (/\s/.test(c)) {
      if (word !== undefined) words.push(word)
      word = undefined
    } else if (word === undefined && (/[|;>]/.test(c) || s.startsWith('&&', i))) break
    else if (c === "'" || c === '"' || (c === '$' && s[i + 1] === "'")) {
      word ??= ''
      ;({ "'": single, '"': double, $: ansi })[c]()
    } else if (c === '\\') {
      i++
      if (s[i] !== '\n' && i < s.length) add(s[i])
    } else add(c)
  }
  if (word !== undefined) words.push(word)
  return words
}

// ---------- the flags ----------
/** What the flags gather on the way. */
interface Draft {
  url: string
  method?: string
  headers: HttpKV[]
  data: string[]
  form: HttpKV[]
  /** -G: the data goes into the address. */
  get: boolean
  json: boolean
  user?: string
  bearer?: string
  notes: Set<string>
}
type Take = (d: Draft, value: string) => void
const header = (name: string): Take => (d, v) => void d.headers.push(kv(name, v))
const dataOf: Take = (d, v) => {
  if (v.startsWith('@')) d.notes.add(`тело из файла ${v.slice(1)} не прочитано — вставьте его сами`)
  else d.data.push(v)
}
/** `name=text`, `=text`, `text` — the text encoded, the name as it is. */
const urlencoded: Take = (d, v) => {
  const m = /^([^=@]*)([=@])([\s\S]*)$/.exec(v)
  if (m?.[2] === '@') return void d.notes.add(`значение из файла ${m[3]} не прочитано — вставьте его сами`)
  d.data.push(m ? `${m[1] ? `${m[1]}=` : ''}${encodeURIComponent(m[3])}` : encodeURIComponent(v))
}
const formField = (literal: boolean): Take => (d, v) => {
  const eq = v.indexOf('=')
  const key = eq < 0 ? v : v.slice(0, eq)
  const value = eq < 0 ? '' : v.slice(eq + 1)
  if (!literal && /^[@<]/.test(value)) {
    d.notes.add(`файл ${value.slice(1)} в форме надо выбрать заново`)
    d.form.push(kv(key, `«файл: ${value.slice(1)}» — выберите заново`, false))
  } else d.form.push(kv(key, value))
}
/** The flags with a value: what each does (nothing — dropped: it is about curl's own work). */
const WITH_VALUE: Record<string, Take> = {
  '--url': (d, v) => void (d.url ||= v),
  '-X': (d, v) => void (d.method = v.toUpperCase()),
  '-H': (d, v) => {
    const m = /^\s*([^:;]+?)\s*(?::\s*([\s\S]*)|;\s*)$/.exec(v)
    if (m) d.headers.push(kv(m[1], (m[2] ?? '').trim()))
  },
  '-d': dataOf,
  '--data-binary': dataOf,
  '--data-raw': (d, v) => void d.data.push(v),
  '--data-urlencode': urlencoded,
  '--json': (d, v) => (dataOf(d, v), void (d.json = true)),
  '-F': formField(false),
  '--form-string': formField(true),
  '-u': (d, v) => void (d.user = v),
  '--oauth2-bearer': (d, v) => void (d.bearer = v),
  '-A': header('User-Agent'),
  '-e': header('Referer'),
  '-b': (d, v) => (v.includes('=') ? header('Cookie')(d, v) : void d.notes.add(`куки из файла ${v} не прочитаны`)),
  '-T': (d, v) => void d.notes.add(`файл ${v} для отправки надо выбрать заново`),
  '-x': (d) => void d.notes.add('прокси из команды не перенесён — он задаётся для всего приложения'),
  '--resolve': (d) => void d.notes.add('--resolve не перенесён'),
  '-E': (d) => void d.notes.add('клиентский сертификат не перенесён'),
  '--key': (d) => void d.notes.add('ключ сертификата не перенесён'),
  '--cacert': (d) => void d.notes.add('--cacert не перенесён'),
  ...Object.fromEntries(['-o', '-m', '-w', '-c', '-D', '--connect-timeout', '--retry', '--retry-delay', '--retry-max-time', '--max-redirs', '--limit-rate', '--ciphers', '--tls-max'].map((f) => [f, () => undefined])),
}
/** The flags with none. */
const ALONE: Record<string, (d: Draft) => void> = {
  '-G': (d) => void (d.get = true),
  '-I': (d) => void (d.method ??= 'HEAD'),
  '-k': (d) => void d.notes.add('-k не перенесён: сертификат сайта проверяется'),
  ...Object.fromEntries(['-s', '-S', '-L', '-i', '-v', '-f', '-g', '-N', '-O', '-J', '-#', '-4', '-6', '-0', '--compressed', '--http1.0', '--http1.1', '--http2', '--http2-prior-knowledge', '--http3', '--globoff', '--no-progress-meter', '--progress-bar', '--location-trusted', '--fail-with-body', '--tlsv1.2', '--tlsv1.3', '--ssl-no-revoke', '--path-as-is'].map((f) => [f, () => undefined])),
}
const LONG: Record<string, string> = {
  '--request': '-X', '--header': '-H', '--data': '-d', '--data-ascii': '-d', '--form': '-F', '--user': '-u', '--user-agent': '-A', '--referer': '-e', '--cookie': '-b', '--cookie-jar': '-c', '--upload-file': '-T',
  '--proxy': '-x', '--cert': '-E', '--output': '-o', '--max-time': '-m', '--write-out': '-w', '--dump-header': '-D', '--get': '-G', '--head': '-I', '--insecure': '-k', '--silent': '-s', '--show-error': '-S',
  '--location': '-L', '--include': '-i', '--verbose': '-v', '--fail': '-f', '--no-buffer': '-N', '--remote-name': '-O',
}
const has = <T>(table: Record<string, T>, k: string): T | undefined => (Object.hasOwn(table, k) ? table[k] : undefined)

function readFlags(words: string[]): Draft {
  const d: Draft = { url: '', headers: [], data: [], form: [], get: false, json: false, notes: new Set() }
  for (let i = 0; i < words.length; i++) {
    const w = words[i]
    if (w === '--next') {
      d.notes.add('взят только первый запрос команды')
      break
    }
    if (!/^-./.test(w)) {
      if (!d.url) d.url = w
      else d.notes.add('взят только первый адрес команды')
      continue
    }
    if (w.startsWith('--')) {
      const flag = has(LONG, w) ?? w
      const take = has(WITH_VALUE, flag)
      if (take) take(d, words[++i] ?? '')
      else if (has(ALONE, flag)) ALONE[flag](d)
      else {
        d.notes.add(`ключ ${w} не перенесён`)
        // (whether it has a value is not known: a word after it that is no address is taken for one)
        if (words[i + 1] !== undefined && !/^-|^https?:/i.test(words[i + 1]) && (d.url || i + 2 < words.length)) i++
      }
      continue
    }
    // short ones, together: -sSLX POST, -XPOST
    for (let at = 1; at < w.length; at++) {
      const flag = `-${w[at]}`
      const take = has(WITH_VALUE, flag)
      if (take) {
        take(d, at + 1 < w.length ? w.slice(at + 1) : (words[++i] ?? ''))
        break
      }
      if (has(ALONE, flag)) ALONE[flag](d)
      else d.notes.add(`ключ ${flag} не перенесён`)
    }
  }
  return d
}

// ---------- the request ----------
const decode = (s: string): string => {
  try {
    return decodeURIComponent(s.replace(/\+/g, ' '))
  } catch {
    return s
  }
}
const pairsOf = (query: string): HttpKV[] =>
  query
    .split('&')
    .filter(Boolean)
    .map((p) => {
      const eq = p.indexOf('=')
      return eq < 0 ? kv(decode(p), '') : kv(decode(p.slice(0, eq)), decode(p.slice(eq + 1)))
    })
/** A text that is a form as it is sent: nothing in it but encoded pairs. */
const isForm = (s: string) => /^[^\s=&{}[\]"<>]+=[^\s&{}[\]"<>]*(&[^\s=&{}[\]"<>]+=[^\s&{}[\]"<>]*)*$/.test(s)

/** Set by the sending itself: one given by hand would only break it. */
const OWN_HEADERS = /^(:.*|content-length|connection|transfer-encoding)$/i

export function parseCurl(text: string): CurlImport {
  const words = shellWords(text.replace(/^\s*\$\s+/, ''))
  if (!/^curl(\.exe)?$/i.test(words[0] ?? '')) throw new Error('Это не команда cURL')
  const d = readFlags(words.slice(1))
  if (!d.url) throw new Error('В команде cURL нет адреса')
  const url = /^([a-z][a-z\d+.-]*:\/\/|\{\{)/i.test(d.url) ? d.url : `http://${d.url}`
  const bare = url.replace(/#.*$/, '')
  const q = bare.indexOf('?')
  const r = newRequest()
  r.url = q < 0 ? bare : bare.slice(0, q)
  r.params = q < 0 ? [] : pairsOf(bare.slice(q + 1))
  r.name = r.url.replace(/^[a-z]+:\/\/[^/]*/i, '').replace(/\/+$/, '') || r.url.replace(/^[a-z]+:\/\//i, '')
  r.headers = d.headers.filter((h) => !OWN_HEADERS.test(h.key))

  const data = d.json ? d.data.join('') : d.data.join('&')
  if (d.get) r.params.push(...pairsOf(data))
  else if (d.form.length) takeForm(r, d)
  else if (d.data.length) takeData(r, data, d.json)
  takeAuth(r, d)

  const method = d.method ?? (r.body.mode === 'none' ? 'GET' : 'POST')
  if ((HTTP_METHODS as readonly string[]).includes(method)) r.method = method as HttpMethod
  else d.notes.add(`метод ${method} заменён на GET`)
  return { request: r, notes: [...d.notes] }
}

const typeOf = (r: HttpRequest) => r.headers.find((h) => h.key.toLowerCase() === 'content-type')
const dropType = (r: HttpRequest) => void (r.headers = r.headers.filter((h) => h.key.toLowerCase() !== 'content-type'))

function takeForm(r: HttpRequest, d: Draft): void {
  r.body = { ...r.body, mode: 'form', rows: d.form }
  dropType(r)
}
/** The data by its type: JSON, a form, else text of that type (curl's own default — a form). */
function takeData(r: HttpRequest, data: string, json: boolean): void {
  const type = typeOf(r)?.value ?? (json ? 'application/json' : 'application/x-www-form-urlencoded')
  if (/\bjson\b/i.test(type) && !jsonBodyError(data)) {
    const graphql = graphqlOfJson(data)
    r.body = graphql ? { ...r.body, mode: 'graphql', ...graphql } : { ...r.body, mode: 'json', text: data }
    if (/^application\/json$/i.test(type)) dropType(r)
  } else if (/x-www-form-urlencoded/i.test(type) && isForm(data)) {
    r.body = { ...r.body, mode: 'urlencoded', rows: pairsOf(data) }
    dropType(r)
  } else {
    r.body = { ...r.body, mode: 'raw', text: data, rawType: type }
    dropType(r)
  }
}
/** A token or a password goes into the authorization (kept encrypted), not into a header. */
function takeAuth(r: HttpRequest, d: Draft): void {
  const at = r.headers.findIndex((h) => h.key.toLowerCase() === 'authorization')
  const token = d.bearer ?? /^Bearer\s+(\S+)$/i.exec(r.headers[at]?.value ?? '')?.[1]
  if (token) {
    r.auth = { ...r.auth, type: 'bearer', token }
    if (at >= 0) r.headers.splice(at, 1)
  } else if (at >= 0 || d.user === undefined) r.auth = { ...r.auth, type: 'none' }
  else {
    const colon = d.user.indexOf(':')
    r.auth = { ...r.auth, type: 'basic', user: colon < 0 ? d.user : d.user.slice(0, colon), pass: colon < 0 ? '' : d.user.slice(colon + 1) }
  }
}
