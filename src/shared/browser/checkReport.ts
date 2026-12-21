import { CHECK_SEVS, kindMeta, type CheckProblem, type CheckState } from '../check'

/** Findings in one answer at most (the rest — by offset). */
export const CHECK_REPORT_MAX = 30
const DETAIL_MAX = 200

/**
 * «Проверка»'s findings as an agent reads them: whether it watches, then the findings — the most severe first, a line
 * each (how severe, what kind, what, how many times, where), a request's method / status; long lists — in parts.
 */
export function checkReport(state: CheckState, problems: readonly CheckProblem[], offset = 0): string {
  const head = state.settings.on ? 'Проверка включена: вкладки браузера под наблюдением.' : 'Проверка выключена (включить — action=on, затем пусть пользователь пройдёт сценарий или обнови страницу).'
  const blocked = state.blocked.length ? `\nНе наблюдаются (открыт DevTools): ${state.blocked.join(', ')}` : ''
  if (!problems.length) return `${head}${blocked}\nНаходок нет.`
  const sorted = [...problems].sort((a, b) => CHECK_SEVS.indexOf(a.sev) - CHECK_SEVS.indexOf(b.sev) || b.last - a.last)
  const part = sorted.slice(offset, offset + CHECK_REPORT_MAX)
  const lines = part.map((p) => {
    const req = p.req ? ` · ${p.req.method} ${p.req.status ?? ''}`.trimEnd() : ''
    const detail = p.detail ? `\n  ${p.detail.replace(/\s+/g, ' ').slice(0, DETAIL_MAX)}` : ''
    return `- [${p.sev}] ${kindMeta(p.kind).label}: ${p.title}${p.count > 1 ? ` ×${p.count}` : ''}${req} · ${p.page}${detail}`
  })
  const rest = sorted.length - offset - part.length
  return `${head}${blocked}\nНаходок: ${sorted.length}\n${lines.join('\n')}${rest > 0 ? `\n[…ещё ${rest} — offset=${offset + part.length}]` : ''}`
}
