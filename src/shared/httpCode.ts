import { BODILESS_METHODS, buildHeaders, buildUrl, type HttpBody, type HttpBodyMode, type HttpRequest, type HttpSettings } from './http'
import { graphqlDraft } from './graphql/document'
import { fill, fillJson } from './httpFill'
import { timeoutOf } from './httpOptions'
import { isSocketUrl } from './httpSocket'
import { toSocketJs, toSocketPython } from './httpSocketCode'

/** A request written as code that sends it: JavaScript (fetch) and Python (requests), the variables filled in. */

type Vars = Record<string, string>
/** The body in a language: lines to put before the call, the call's own arguments. */
interface CodeBody {
  before?: string[]
  /** The value of `body` (JS), the keyword arguments (Python). */
  args: string[]
  /** It needs this import. */
  imports?: string
  /** The library sets the Content-Type itself. */
  ownType?: boolean
}
const rows = (b: HttpBody, vars: Vars) => b.rows.filter((r) => r.on && r.key).map((r) => ({ key: fill(r.key, vars), value: fill(r.value, vars), file: !!r.file }))
const baseName = (path: string) => path.split(/[\\/]/).at(-1) ?? path
const parsed = (text: string): { ok: boolean; value?: unknown } => {
  try {
    return { ok: true, value: JSON.parse(text) }
  } catch {
    return { ok: false }
  }
}

// ---------- JavaScript ----------

const js = (s: string): string => JSON.stringify(s)
const indented = (text: string, pad: string) => text.split('\n').join(`\n${pad}`)
const jsJson = (text: string): CodeBody => {
  const v = parsed(text)
  return { args: [v.ok ? `JSON.stringify(${indented(JSON.stringify(v.value, null, 2), '  ')})` : js(text)] }
}
const FS_IMPORT = "import { openAsBlob } from 'node:fs'"
const JS_BODY: Record<HttpBodyMode, (b: HttpBody, vars: Vars) => CodeBody> = {
  none: () => ({ args: [] }),
  json: (b, vars) => jsJson(fillJson(b.text, vars)),
  graphql: (b, vars) => jsJson(graphqlDraft(b, vars)),
  raw: (b, vars) => ({ args: [js(fill(b.text, vars))] }),
  urlencoded: (b, vars) => ({ args: [`new URLSearchParams([\n${rows(b, vars).map((r) => `    [${js(r.key)}, ${js(r.value)}],`).join('\n')}\n  ])`] }),
  form: (b, vars) => {
    const list = rows(b, vars)
    return {
      before: ['const form = new FormData()', ...list.map((r) => (r.file ? `form.append(${js(r.key)}, await openAsBlob(${js(r.value)}), ${js(baseName(r.value))})` : `form.append(${js(r.key)}, ${js(r.value)})`)), ''],
      args: ['form'],
      ownType: true,
      ...(list.some((r) => r.file) ? { imports: FS_IMPORT } : {}),
    }
  },
  file: (b, vars) => ({ args: [`await openAsBlob(${js(fill(b.file ?? '', vars))})`], imports: FS_IMPORT }),
}

/** What both languages take of a request. */
function partsOf(r: HttpRequest, vars: Vars, settings: HttpSettings | undefined, body: CodeBody) {
  const headers = buildHeaders(r, vars, settings).filter(([k]) => !(body.ownType && k.toLowerCase() === 'content-type'))
  return { url: buildUrl(r, vars), headers, timeout: timeoutOf(r.options?.timeoutSec ?? settings?.timeoutSec) ?? 60 }
}
const sendsBody = (r: HttpRequest) => !BODILESS_METHODS.has(r.method)

export function toFetchCode(r: HttpRequest, vars: Vars, settings?: HttpSettings): string {
  if (isSocketUrl(buildUrl(r, vars))) return toSocketJs(r, vars, settings)
  const body = sendsBody(r) ? JS_BODY[r.body.mode](r.body, vars) : { args: [] }
  const { url, headers, timeout } = partsOf(r, vars, settings, body)
  const notes = [r.options?.verify === false ? '// Сертификат сервера не проверяется: запускайте с NODE_TLS_REJECT_UNAUTHORIZED=0' : '', r.options?.cert && r.options.cert.kind !== 'none' ? '// Клиентский сертификат в fetch не задаётся — нужен Agent из пакета undici' : '']
  return [
    ...(body.imports ? [body.imports, ''] : []),
    ...notes.filter(Boolean),
    ...(body.before ?? []),
    `const response = await fetch(${js(url)}, {`,
    `  method: ${js(r.method)},`,
    ...(headers.length ? ['  headers: [', ...headers.map(([k, v]) => `    [${js(k)}, ${js(v)}],`), '  ],'] : []),
    ...(body.args.length ? [`  body: ${body.args[0]},`] : []),
    ...(r.options?.redirects === false ? ["  redirect: 'manual',"] : []),
    `  signal: AbortSignal.timeout(${timeout * 1000}),`,
    '})',
    '',
    'console.log(response.status, await response.text())',
  ].join('\n')
}

// ---------- Python ----------

/** A text as a Python literal (JSON's escapes are Python's too, but for a character beyond the first plane). */
const py = (s: string): string => JSON.stringify(s)
const PY_WORDS: Record<string, string> = { null: 'None', true: 'True', false: 'False' }
/** A JSON value as a Python literal. */
function pyValue(v: unknown, pad = '    '): string {
  if (typeof v === 'string') return py(v)
  if (v === null || typeof v !== 'object') return PY_WORDS[String(v)] ?? String(v)
  const inner = `${pad}    `
  const items = Array.isArray(v) ? v.map((x) => `${inner}${pyValue(x, inner)},`) : Object.entries(v).map(([k, x]) => `${inner}${py(k)}: ${pyValue(x, inner)},`)
  const [open, close] = Array.isArray(v) ? ['[', ']'] : ['{', '}']
  return items.length ? `${open}\n${items.join('\n')}\n${pad}${close}` : `${open}${close}`
}
const pyPairs = (list: ReadonlyArray<{ key: string; value: string }>) => `[\n${list.map((r) => `        (${py(r.key)}, ${py(r.value)}),`).join('\n')}\n    ]`
const pyJson = (text: string): CodeBody => {
  const v = parsed(text)
  return { args: [v.ok ? `json=${pyValue(v.value)}` : `data=${py(text)}.encode("utf-8")`] }
}
const PY_BODY: Record<HttpBodyMode, (b: HttpBody, vars: Vars) => CodeBody> = {
  none: () => ({ args: [] }),
  json: (b, vars) => pyJson(fillJson(b.text, vars)),
  graphql: (b, vars) => pyJson(graphqlDraft(b, vars)),
  raw: (b, vars) => ({ args: [`data=${py(fill(b.text, vars))}.encode("utf-8")`] }),
  urlencoded: (b, vars) => ({ args: [`data=${pyPairs(rows(b, vars))}`] }),
  form: (b, vars) => ({
    // (a field with no file name is a plain field: the form stays multipart without files too)
    args: [`files=[\n${rows(b, vars).map((r) => `        (${py(r.key)}, ${r.file ? `(${py(baseName(r.value))}, open(${py(r.value)}, "rb"))` : `(None, ${py(r.value)})`}),`).join('\n')}\n    ]`],
    ownType: true,
  }),
  file: (b, vars) => ({ args: [`data=open(${py(fill(b.file ?? '', vars))}, "rb")`] }),
}
/** The certificates as `requests` takes them. */
function pyCert(r: HttpRequest): string[] {
  const c = r.options?.cert
  if (!c || c.kind === 'none') return []
  return c.kind === 'pem' ? [`cert=(${py(c.file)}, ${py(c.key)})`] : []
}

export function toPythonCode(r: HttpRequest, vars: Vars, settings?: HttpSettings): string {
  if (isSocketUrl(buildUrl(r, vars))) return toSocketPython(r, vars, settings)
  const body = sendsBody(r) ? PY_BODY[r.body.mode](r.body, vars) : { args: [] }
  const { url, headers, timeout } = partsOf(r, vars, settings, body)
  const args = [
    py(r.method),
    py(url),
    // (a dict: `requests` takes no name twice)
    ...(headers.length ? [`headers={\n${headers.map(([k, v]) => `        ${py(k)}: ${py(v)},`).join('\n')}\n    }`] : []),
    ...body.args,
    ...(r.options?.redirects === false ? ['allow_redirects=False'] : []),
    ...(r.options?.verify === false ? ['verify=False'] : []),
    ...pyCert(r),
    `timeout=${timeout}`,
  ]
  return [
    'import requests',
    '',
    ...(r.options?.cert?.kind === 'pfx' ? ['# requests не читает .pfx: переведите сертификат в .pem и передайте cert=(файл, ключ)'] : []),
    'response = requests.request(',
    ...args.map((a) => `    ${a},`),
    ')',
    '',
    'print(response.status_code, response.text)',
  ].join('\n')
}

/** The languages a request is written in. */
export const HTTP_CODE = {
  js: { label: 'JavaScript (fetch)', make: toFetchCode },
  python: { label: 'Python (requests)', make: toPythonCode },
} as const
export type HttpCodeLang = keyof typeof HTTP_CODE
export const HTTP_CODE_LANGS = Object.keys(HTTP_CODE) as HttpCodeLang[]
