import { browserSession } from './profileSession'
import { readSome } from './linkPreview'
import { htmlText } from '../../shared/web/htmlText'

/** How long an address is waited for; how much of it is read. */
const READ_TIMEOUT_MS = 20_000
const READ_BYTES = 3_000_000
/** Less text than this from an HTML page — the page is built by its scripts (read it in a tab). */
const SCRIPT_PAGE_TEXT = 200

/** What is read as text: HTML (made text), and text, JSON, XML, scripts, Markdown as they are. */
const isHtml = (type: string) => /html/i.test(type)
const isText = (type: string) => /^text\/|json|xml|javascript|ecmascript|yaml|toml|markdown|csv|x-sh|x-python/i.test(type)

/** A body with no type named: text unless it has NUL bytes near its start (a binary file). */
const looksText = (bytes: Uint8Array) => !bytes.subarray(0, 4096).includes(0)

/** A body's characters in the charset the server names (unknown — UTF-8). */
function decode(bytes: Uint8Array, type: string): string {
  const cs = type.match(/charset=["']?([\w-]+)/i)?.[1]
  try {
    return new TextDecoder(cs ?? 'utf-8').decode(bytes)
  } catch {
    return new TextDecoder().decode(bytes)
  }
}

/**
 * An http(s) address read for an agent, without a tab: through the browser's profile (a site one is signed in to
 * answers as to the person), no scripts run. A page — its text with links; a file — as it is; something else — what
 * it is. The address it ended at, said (a redirect).
 */
export async function readWebText(url: string): Promise<string> {
  const res = await browserSession().fetch(url, {
    headers: { accept: 'text/html,application/xhtml+xml,text/plain;q=0.9,application/json;q=0.9,*/*;q=0.5' },
    signal: AbortSignal.timeout(READ_TIMEOUT_MS),
  })
  const type = (res.headers.get('content-type') ?? '').toLowerCase()
  const at = res.url && res.url !== url ? ` (переадресовано на ${res.url})` : ''
  const head = `${url}${at} · ${res.status}${type ? ` · ${type.split(';')[0]}` : ''}`
  if (type && !isHtml(type) && !isText(type)) {
    void res.body?.cancel().catch(() => undefined)
    const size = res.headers.get('content-length')
    return `${head}${size ? ` · ${size} байт` : ''}\nНе текст — не читается.`
  }
  const bytes = await readSome(res, READ_BYTES + 1)
  if (!type && !looksText(bytes)) return `${head}\nНе текст — не читается.`
  const cut = bytes.length > READ_BYTES ? `\n…прочитаны первые ${READ_BYTES} байт` : ''
  const body = decode(bytes.subarray(0, READ_BYTES), type)
  if (!res.ok) {
    const said = (isHtml(type) ? htmlText(body, res.url || url).text : body).trim()
    return `${head}\nОшибка ${res.status}${said ? `:\n${said.slice(0, 1000)}` : ''}`
  }
  if (!isHtml(type)) return `${head}\n\n${body}${cut}`
  const page = htmlText(body, res.url || url)
  const built = page.text.length < SCRIPT_PAGE_TEXT ? '\n(текста почти нет — страницу собирают её скрипты: открой её во вкладке browser_go и прочитай page_read)' : ''
  return `${head}${page.title ? `\n«${page.title}»` : ''}\n\n${page.text}${cut}${built}`
}
