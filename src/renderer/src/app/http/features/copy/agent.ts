import { toCurl, type HttpDoc, type HttpRequest } from '../../../../../../shared/http'
import { AUTH_SECRETS } from '../../../../../../shared/httpAuth'
import { HTTP_CODE, HTTP_CODE_LANGS } from '../../../../../../shared/httpCode'
import { docVarMap, envOf } from '../../../../../../shared/httpEnv'
import { effectiveIn } from '../../../../../../shared/httpInherit'
import { oneOf } from '../../agentArgs'

/** A request as code for an agent: no secret in it. */
export const AGENT_CODE_LANGS = ['curl', ...HTTP_CODE_LANGS] as const
const MAKE = { curl: toCurl, ...Object.fromEntries(HTTP_CODE_LANGS.map((l) => [l, HTTP_CODE[l].make])) } as Record<(typeof AGENT_CODE_LANGS)[number], typeof toCurl>

/** The variables in effect but the secret ones: those stay in the code by their names. */
function openVars(doc: HttpDoc): Record<string, string> {
  const vars = docVarMap(doc)
  const secret = new Set([...doc.vars, ...(envOf(doc)?.vars ?? [])].filter((v) => v.secret).map((v) => v.key))
  return Object.fromEntries(Object.entries(vars).filter(([k]) => !secret.has(k)))
}
/** The secrets typed right into the authorization hidden (a variable's name is none). */
function withoutSecrets(r: HttpRequest): HttpRequest {
  const copy = JSON.parse(JSON.stringify(r)) as HttpRequest
  for (const at of Object.values(AUTH_SECRETS)) {
    const v = at.get(copy.auth)
    if (v && !/^\s*\{\{[^}]*\}\}\s*$/.test(v)) at.set(copy.auth, '<секрет>')
  }
  return copy
}
export function agentCode(doc: HttpDoc, r: HttpRequest, lang: unknown): string {
  return MAKE[oneOf(AGENT_CODE_LANGS, lang, 'Язык')](withoutSecrets(effectiveIn(doc.items, r)), openVars(doc), doc.settings)
}
