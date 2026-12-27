import { safeStorage } from 'electron'
import type { HttpDoc, HttpKV, HttpNode } from '../../shared/http'
import { AUTH_SECRETS, type HttpAuth } from '../../shared/httpAuth'
import type { HttpExample } from '../../shared/httpExamples'
import type { HttpCert } from '../../shared/httpOptions'

/**
 * The collection's secrets on disk: secret variables, the authorizations' tokens and passwords, the certificates'
 * passwords and the saved examples' texts go encrypted
 * (Windows DPAPI), never as plain text. One not readable now (another Windows user, DPAPI failed) is shown empty and
 * kept encrypted until typed anew.
 */
type SealedRow = HttpKV & { enc?: string }
type SealedAuth = HttpAuth & { enc?: Record<string, string> }

const seal = (text: string): string => safeStorage.encryptString(text).toString('base64')
function open(enc: string): string | undefined {
  try {
    return safeStorage.decryptString(Buffer.from(enc, 'base64'))
  } catch {
    return undefined
  }
}

const sealRow = (v: SealedRow): SealedRow => (v.secret && v.value ? { ...v, value: '', enc: seal(v.value) } : v)
function openRow(v: SealedRow): SealedRow {
  if (!v.enc) return v
  const { enc, ...rest } = v
  const value = open(enc)
  return value === undefined ? { ...rest, value: '', enc } : { ...rest, value }
}

/** A copy whose nested parts can be written to. */
const copyAuth = (a: SealedAuth): SealedAuth => ({ ...a, ...(a.apiKey ? { apiKey: { ...a.apiKey } } : {}), ...(a.oauth ? { oauth: { ...a.oauth } } : {}) })
function sealAuth(auth: SealedAuth): SealedAuth {
  const a = copyAuth(auth)
  const enc = { ...a.enc }
  for (const [name, at] of Object.entries(AUTH_SECRETS)) {
    const value = at.get(a)
    if (!value) continue
    enc[name] = seal(value)
    at.set(a, '')
  }
  delete a.enc
  return Object.keys(enc).length ? { ...a, enc } : a
}
function openAuth(auth: SealedAuth): SealedAuth {
  if (!auth.enc) return auth
  const { enc, ...rest } = auth
  const a = copyAuth(rest)
  const left: Record<string, string> = {}
  for (const [name, text] of Object.entries(enc)) {
    const value = open(text)
    if (value === undefined) left[name] = text
    else AUTH_SECRETS[name]?.set(a, value)
  }
  return Object.keys(left).length ? { ...a, enc: left } : a
}

type SealedCert = HttpCert & { enc?: string }
const sealCert = (c: SealedCert): SealedCert => (c.pass ? { ...c, pass: '', enc: seal(c.pass) } : c)
function openCert(c: SealedCert): SealedCert {
  if (!c.enc) return c
  const { enc, ...rest } = c
  const pass = open(enc)
  return pass === undefined ? { ...rest, enc } : { ...rest, pass }
}
type SealedExample = HttpExample & { enc?: string }
/** (one kept encrypted because it could not be read stays as it is) */
const sealExample = (e: SealedExample): SealedExample => (e.enc ? e : { ...e, headers: [], body: '', enc: seal(JSON.stringify({ headers: e.headers, body: e.body })) })
function openExample(e: SealedExample): SealedExample {
  if (!e.enc) return e
  const { enc, ...rest } = e
  const text = open(enc)
  return text === undefined ? e : { ...rest, ...(JSON.parse(text) as Pick<HttpExample, 'headers' | 'body'>) }
}

/** How each kind of secret is put away or read back. */
interface SecretsWay {
  row: (v: SealedRow) => SealedRow
  auth: (a: SealedAuth) => SealedAuth
  cert: (c: SealedCert) => SealedCert
  example: (e: SealedExample) => SealedExample
}
const SEAL: SecretsWay = { row: sealRow, auth: sealAuth, cert: sealCert, example: sealExample }
const OPEN: SecretsWay = { row: openRow, auth: openAuth, cert: openCert, example: openExample }
const mapNodes = (items: HttpNode[], way: SecretsWay): HttpNode[] =>
  items.map(
    (n) =>
      ({
        ...n,
        ...(n.auth ? { auth: way.auth(n.auth) } : {}),
        ...(n.options?.cert ? { options: { ...n.options, cert: way.cert(n.options.cert) } } : {}),
        ...(n.type === 'request' && n.examples ? { examples: n.examples.map(way.example) } : {}),
        ...(n.type === 'folder' ? { children: mapNodes(n.children, way) } : {}),
      }) as HttpNode,
  )
const mapSecrets = (doc: HttpDoc, way: SecretsWay): HttpDoc => ({
  ...doc,
  items: mapNodes(doc.items, way),
  vars: doc.vars.map(way.row),
  ...(doc.envs ? { envs: doc.envs.map((e) => ({ ...e, vars: e.vars.map(way.row) })) } : {}),
})

/** The collection as it goes to disk (no encryption here — as it is). */
export const sealDoc = (doc: HttpDoc): HttpDoc => (safeStorage.isEncryptionAvailable() ? mapSecrets(doc, SEAL) : doc)
/** The collection as it is worked with. */
export const openDoc = (doc: HttpDoc): HttpDoc => mapSecrets(doc, OPEN)

/** An authorization's secret lies in the file as plain text (written before they were encrypted). */
export function hasPlainAuth(items: HttpNode[]): boolean {
  if (!safeStorage.isEncryptionAvailable()) return false
  return items.some((n) => (n.auth && Object.values(AUTH_SECRETS).some((at) => at.get(n.auth!))) || (n.type === 'folder' && hasPlainAuth(n.children)))
}
