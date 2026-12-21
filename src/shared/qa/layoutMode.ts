import { NO_ACTIONS, indent, type Wrapped } from './scenarioLines'
import { unwrapCheck } from './unwrap'
import { wrapCheck } from './wrap'

// ---------- the layout's way: on the page at its line / the whole scenario on each screen ----------
export type LayoutMode = 'here' | 'each'
export const layoutModeOf = (code: string): LayoutMode | undefined => (/^\s*await\s+qa\.layoutEach\(/m.test(code) ? 'each' : /^\s*await\s+qa\.layout\(/m.test(code) ? 'here' : undefined)
/**
 * The layout check switched: «here» — a line after the actions (the page where it stands, on every screen); «each» —
 * the actions from the scenario's first page line wrapped, run anew on each screen.
 */
export function setLayoutMode(code: string, mode: LayoutMode): Wrapped {
  if (layoutModeOf(code) === mode) return { code }
  const plain = unwrapCheck(code, 'layout')
  if (mode === 'here') return wrapCheck(plain, 'layout')
  if (/\bqa\.eachFile\(/.test(plain)) return { error: 'Сценарий уже идёт с каждым файлом набора — весь сценарий на каждом экране с этим не сочетается. Оставьте вёрстку «на этой странице»' }
  if (/\bqa\.fieldMatrix\(/.test(plain)) return { error: 'Матрица значений полей уже прогоняет сценарий много раз — весь сценарий на каждом экране с ней не сочетается. Уберите матрицу или оставьте вёрстку «на этой странице»' }
  const lines = plain.replace(/\s+$/, '').split('\n')
  const start = lines.findIndex((l) => /^\s*await\s+page\./.test(l))
  if (start < 0) return { error: NO_ACTIONS }
  const out = [...lines.slice(0, start), 'await qa.layoutEach({ widths: [375, 768, 1280, 1920], zooms: [100] }, async () => {', ...indent(lines.slice(start)), '}) // шаг: Весь сценарий на каждом экране — вёрстка там, где он кончился']
  return { code: out.join('\n') }
}
