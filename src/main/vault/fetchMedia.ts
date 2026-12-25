import { net } from 'electron'
import { dataUrlBytes, MAX_MEDIA } from '../../shared/mediaSniff'

/** How long a medium taken by its address may load. */
const FETCH_MS = 20_000

/** The bytes at an address: a `data:` one read, an http(s) one downloaded (size and time held). Nothing is written. */
export async function fetchMediaBytes(url: string): Promise<Uint8Array> {
  if (url.startsWith('data:')) {
    const b = dataUrlBytes(url)
    if (!b) throw new Error('Не удалось прочитать данные адреса data:')
    return b
  }
  if (!/^https?:\/\//i.test(url)) throw new Error('Можно взять файл только по ссылке http(s) или data:')
  const ctl = new AbortController()
  const t = setTimeout(() => ctl.abort(), FETCH_MS)
  try {
    const r = await net.fetch(url, { signal: ctl.signal })
    if (!r.ok) throw new Error(`Сайт ответил ${r.status}`)
    const len = Number(r.headers.get('content-length') ?? 0)
    if (len > MAX_MEDIA) throw new Error(`Файл больше ${MAX_MEDIA / 1024 / 1024} МБ`)
    return new Uint8Array(await r.arrayBuffer())
  } catch (e) {
    throw new Error(ctl.signal.aborted ? `Файл не загрузился за ${FETCH_MS / 1000} секунд` : e instanceof Error ? e.message : String(e))
  } finally {
    clearTimeout(t)
  }
}
