import { kv, newRequest, type HttpMethod } from '../../../shared/http'
import { statusHint } from '../../../shared/httpStatusHints'
import { brokenPathsText, interpolate, type BrokenPath } from '../../domain/values'
import type { BlockRunner } from '../../engine/blockRunner'
import { cutText, indentText, RUN_STATE_TEXT, tookText } from '../../engine/reportText'
import { runApi } from '../../engine/runApi'
import { LatestRuns, trackedRun } from '../../engine/trackedRun'
import { fillBody, parseHttpText, publishedAnswer } from './httpText'

/** Requests going on (a request run again before the first answered — the first answer is dropped). */
const latest = new LatestRuns()

/**
 * A request block run: its {{ values }} filled from the env (the HTTP section's variables fill the rest), sent by the
 * main process; its answer kept and published under the block's name.
 */
export const runner: BlockRunner = {
  async run({ env, item }) {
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
    const filled = fillBody(p.body, ctype, ctx)
    const body = noted(filled)
    const req = newRequest(item.info.name ?? 'Блок заметки')
    req.method = (p.method as HttpMethod) || 'GET'
    req.url = url
    req.headers = headers.map(([k, v]) => kv(k, v))
    if (body) req.body = filled.json ? { mode: 'json', text: body, rawType: 'application/json', rows: [] } : { mode: 'raw', text: body, rawType: ctype || 'text/plain', rows: [] }
    return trackedRun(latest, env, item.key, { state: 'run', at: Date.now(), request: { method: req.method, url, headers, body, missing } }, async ({ runId }) => {
      // a value of the note with a wrong path into it: never sent empty or as {{ }} (the HTTP variables fill only
      // names the note has not)
      if (broken.length) return { ok: false, run: { error: `Неверный путь к значению:\n${brokenPathsText(broken)}` } }
      const doc = await runApi().httpLoad()
      const out = await runApi().httpRun(req, doc, runId)
      const answer = out.response
      return {
        ok: !out.error && !!answer,
        run: { ms: answer?.time, response: answer, error: out.error, logs: out.logs.map((t) => ({ level: 'log', text: t })) },
        publish: () => answer && item.info.name && env.publish(item.info.name, publishedAnswer(answer), 'http', item.key),
      }
    })
  },
  stop(env, key) {
    const id = latest.current(env.runSlot(key))
    if (id) void runApi().httpAbort(id)
  },
  resultOf: (run) => (run.response ? publishedAnswer(run.response) : undefined),
  reportHeadline: (r) => `${r.response ? `${r.response.status} ${r.response.statusText}` : RUN_STATE_TEXT[r.state]}${tookText(r.ms)}`,
  reportDetails(r, { brief }) {
    const out = r.request ? [`${r.request.method} ${r.request.url}`] : []
    const res = r.response
    if (brief || !res) return out
    const hint = statusHint(res.status)
    if (hint) out.push(`Что значит ${res.status}: ${hint}`)
    const type = res.headers.find(([h]) => h.toLowerCase() === 'content-type')?.[1]?.split(';')[0]
    out.push(`Ответ: ${res.size < 1024 ? `${res.size} Б` : `${(res.size / 1024).toFixed(1)} КБ`}${type ? `, ${type}` : ''}`)
    if (res.body) out.push(`Тело (начало):\n${indentText(cutText(res.body, 600))}`)
    return out
  },
  loopRow: (v) => {
    const a = v as { status?: number; time?: number; body?: unknown }
    return { status: a.status, time: a.time, body: a.body }
  },
}
