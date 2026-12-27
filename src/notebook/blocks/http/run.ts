import { kv, newRequest, type HttpBody, type HttpMethod, type HttpResponse, type HttpRunResult } from '../../../shared/http'
import { docVarMap, envNamed } from '../../../shared/httpEnv'
import { FEED_LABEL, feedEndText } from '../../../shared/httpFeed'
import { ONLY_BY_HAND } from '../../../shared/httpGuard'
import type { HttpOptions } from '../../../shared/httpOptions'
import { statusHint } from '../../../shared/httpStatusHints'
import type { BlockInfo } from '../../domain/blockInfo'
import { brokenPathsText, interpolate, interpolateJson, type BrokenPath, type Values } from '../../domain/values'
import type { BlockRunner } from '../../engine/blockRunner'
import { LiveAnswer, mayStream } from './liveAnswer'
import { cutText, indentText, RUN_STATE_TEXT, tookText } from '../../engine/reportText'
import { runApi } from '../../engine/runApi'
import { LatestRuns, trackedRun } from '../../engine/trackedRun'
import { feedAsBody, fillBody, GRAPHQL, joinGraphql, parseHttpText, publishedAnswer, splitGraphql } from './httpText'

/** Requests going on (a request run again before the first answered — the first answer is dropped). */
const latest = new LatestRuns()

type Noted = (r: ReturnType<typeof interpolate>) => string
/** The body filled with the note's values: as it is sent, as it is shown. */
function bodyOf(method: string, template: string, type: string, ctx: Values, noted: Noted): { shown: string; body?: HttpBody } {
  if (method === GRAPHQL) {
    const parts = splitGraphql(template)
    const text = noted(interpolate(parts.text, ctx))
    const variables = noted(interpolateJson(parts.variables, ctx))
    return { shown: joinGraphql('', { text, variables }).trimStart(), body: { mode: 'graphql', text, variables, rawType: '', rows: [] } }
  }
  const filled = fillBody(template, type, ctx)
  const text = noted(filled)
  if (!text) return { shown: '' }
  return { shown: text, body: filled.json ? { mode: 'json', text, rawType: 'application/json', rows: [] } : { mode: 'raw', text, rawType: type || 'text/plain', rows: [] } }
}
/** How it goes: `timeout=` — for an answer and for a stream alike (one listened to till it is stopped, `endless`, — for its connection only); `login=` — with the built-in browser's sign-in or not. */
const optionsOf = ({ timeout, login }: BlockInfo, endless: boolean): HttpOptions => ({ ...(timeout ? { timeoutSec: timeout, ...(endless ? {} : { streamSec: timeout }) } : {}), ...(login ? { cookies: login === 'browser' } : {}) })
/** The answer as a note keeps it: a stream's messages — its body (hidden, shared, shown as any other). */
function keptAnswer(r: HttpResponse): { answer: HttpResponse; stream?: string; broke?: string } {
  const { feed, ...rest } = r
  if (!feed) return { answer: r }
  const stream = `${FEED_LABEL[feed.kind]} · сообщений: ${feed.dropped + feed.messages.length} · ${feedEndText(feed)}`
  return { answer: { ...rest, body: feedAsBody(feed) }, stream, ...(feed.ended === 'error' ? { broke: feedEndText(feed) } : {}) }
}

/**
 * A request block run: its {{ values }} filled from the env (the HTTP section's variables fill the rest), sent by the
 * main process; its answer kept and published under the block's name.
 */
export const runner: BlockRunner = {
  async run({ env, item, limited }) {
    const ctx = env.values()
    const p = parseHttpText(item.body)
    // (missing — the names the note has not: the HTTP variables may fill them; broken — a wrong path into a value it has)
    const missing: string[] = []
    const broken: BrokenPath[] = []
    const noted = (r: ReturnType<typeof interpolate>) => {
      const wrong = new Set(r.broken.map((b) => b.path))
      missing.push(...r.missing.filter((m) => !wrong.has(m)))
      broken.push(...r.broken)
      return r.text
    }
    const fill = (s: string) => noted(interpolate(s, ctx))
    const url = fill(p.url)
    const headers = p.headers.map(([k, v]) => [k, fill(v)] as [string, string])
    const ctype = headers.find(([k]) => k.toLowerCase() === 'content-type')?.[1] ?? ''
    const { shown, body } = bodyOf(p.method, p.body, ctype, ctx, noted)
    const req = newRequest(item.info.name ?? 'Блок заметки')
    req.method = p.method === GRAPHQL ? 'POST' : (p.method as HttpMethod)
    req.url = url
    req.headers = headers.map(([k, v]) => kv(k, v))
    if (body) req.body = body
    // (a WebSocket's address: its body is what it says first)
    if (shown && p.method !== GRAPHQL) req.socket = { protocols: '', messages: [{ text: shown, auto: true }] }
    // (`live` — only when someone is there to stop it)
    const endless = !!item.info.live && !limited
    req.options = optionsOf(item.info, endless)
    const request = { method: req.method, url, headers, body: shown, missing }
    // (run again while its stream is open: the old connection is not left behind)
    const before = latest.current(env.runSlot(item.key))
    if (before) void runApi().httpAbort(before)
    const going = mayStream({ state: 'run', at: Date.now(), request })
    return trackedRun(latest, env, item.key, going, async ({ runId, slot }) => {
      // a value of the note with a wrong path into it: never sent empty or as {{ }} (the HTTP variables fill only
      // names the note has not)
      if (broken.length) return { ok: false, run: { error: `Неверный путь к значению:\n${brokenPathsText(broken)}` } }
      const doc = await runApi().httpLoad()
      if (item.info.env) {
        const own = envNamed(doc, item.info.env)
        // (never sent with another stand's values)
        if (!own) return { ok: false, run: { error: `В разделе HTTP нет окружения «${item.info.env}» — выберите другое в настройках блока` } }
        doc.env = own.id
      }
      const known = docVarMap(doc)
      const live = new LiveAnswer(runId, env, { key: item.key, name: item.info.name }, going, () => latest.isLatest(slot, runId))
      let out: HttpRunResult | undefined
      try {
        out = await runApi().httpRun(req, doc, runId, { watch: true, limited: !endless })
      } finally {
        live.end(out?.response)
      }
      const { answer, stream, broke }: Partial<ReturnType<typeof keptAnswer>> = out.response ? keptAnswer(out.response) : {}
      return {
        ok: !out.error && !!answer && !broke,
        run: { request: { ...request, missing: missing.filter((m) => !Object.hasOwn(known, m)) }, ms: answer?.time, response: answer, stream, login: out.session, signIn: out.signIn, error: out.needsYes ? `${out.needsYes}. ${ONLY_BY_HAND}` : (out.error ?? broke), logs: out.logs.map((t) => ({ level: 'log', text: t })) },
        publish: () => answer && item.info.name && env.publish(item.info.name, publishedAnswer(answer, !!stream), 'http', item.key, !!stream),
      }
    })
  },
  stop(env, key) {
    const id = latest.current(env.runSlot(key))
    if (id) void runApi().httpAbort(id)
  },
  resultOf: (run) => (run.response ? publishedAnswer(run.response, !!run.stream) : undefined),
  reportHeadline: (r) => `${r.response ? `${r.response.status} ${r.response.statusText}` : RUN_STATE_TEXT[r.state]}${tookText(r.ms)}`,
  reportDetails(r, { brief }) {
    const out = r.request ? [`${r.request.method} ${r.request.url}`] : []
    const res = r.response
    if (brief || !res) return out
    const hint = statusHint(res.status)
    if (hint) out.push(`Что значит ${res.status}: ${hint}`)
    const type = res.headers.find(([h]) => h.toLowerCase() === 'content-type')?.[1]?.split(';')[0]
    out.push(`Ответ: ${res.size < 1024 ? `${res.size} Б` : `${(res.size / 1024).toFixed(1)} КБ`}${type ? `, ${type}` : ''}`)
    if (r.stream) out.push(`Поток: ${r.stream}`)
    if (res.body) out.push(`Тело (начало):\n${indentText(cutText(res.body, 600))}`)
    return out
  },
  loopRow: (v) => {
    const a = v as { status?: number; time?: number; body?: unknown }
    return { status: a.status, time: a.time, body: a.body }
  },
}
