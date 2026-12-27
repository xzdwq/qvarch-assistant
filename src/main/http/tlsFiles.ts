import { readFileSync } from 'node:fs'
import { fill } from '../../shared/httpFill'
import type { HttpOptions } from '../../shared/httpOptions'

/** A connection's own certificates, as Node's TLS takes them. */
export interface TlsOptions {
  pfx?: Buffer
  cert?: Buffer
  key?: Buffer
  passphrase?: string
  rejectUnauthorized?: boolean
}
/** The client's certificate read, the server's checked or not (undefined — the usual connection). */
export function tlsOf(o: HttpOptions, vars: Record<string, string>): TlsOptions | undefined {
  const cert = o.cert && o.cert.kind !== 'none' ? o.cert : undefined
  if (o.verify !== false && !cert) return undefined
  const read = (path: string, what: string) => {
    const file = fill(path, vars).trim()
    if (!file) throw new Error(`Не выбран ${what}`)
    try {
      return readFileSync(file)
    } catch {
      throw new Error(`Не прочитан ${what}: ${file}`)
    }
  }
  const passphrase = cert?.pass ? { passphrase: fill(cert.pass, vars) } : {}
  const own = !cert ? {} : cert.kind === 'pfx' ? { pfx: read(cert.file, 'файл сертификата .pfx'), ...passphrase } : { cert: read(cert.file, 'файл сертификата .pem'), key: read(cert.key, 'файл ключа .pem'), ...passphrase }
  return { ...own, ...(o.verify === false ? { rejectUnauthorized: false } : {}) }
}
