import { indent, quote, type Wrapped } from './scenarioLines'

/** An upload's line: its file as qa.file('Набор/файл') — in setInputFiles(…) or qa.dropFiles(…, …). */
const UPLOAD = /(\.setInputFiles\(|qa\.dropFiles\(.+?, )qa\.file\(('([^'/]+)\/[^']+')\)\)/
/** The scenario once per file of the set the recorded file is in: its upload takes `file`. */
export function filesWrap(lines: string[]): Wrapped {
  if (lines.some((l) => /\bqa\.(fieldMatrix|layoutEach)\(/.test(l))) return { error: 'Сценарий уже прогоняется много раз (матрица / весь сценарий на каждом экране) — с разными файлами это не сочетается' }
  const at = lines.findIndex((l) => UPLOAD.test(l))
  if (at < 0) return { error: 'В сценарии нет загрузки файла. Запишите выбор файла («Записать» → выбрать файл в поле загрузки) — файл сохранится в «Тестовые файлы → Записанные»' }
  const m = UPLOAD.exec(lines[at])!
  const start = lines.findIndex((l) => /^\s*await\s+page\./.test(l))
  if (start < 0 || start > at) return { error: 'Перед загрузкой файла нет открытия страницы — запишите сценарий с начала' }
  const body = lines.slice(start).map((l, i) => (start + i === at ? l.replace(UPLOAD, '$1file)') : l))
  // the upload's request seen while recording («// загрузка → POST /api/…» under its line) — the run rests on it
  const up = /^\s*\/\/ загрузка → (.+?)\s*$/.exec(lines[at + 1] ?? '')?.[1]
  const out = [...lines.slice(0, start), `await qa.eachFile({ set: ${quote(m[3])}, recorded: ${m[2]}${up ? `, upload: ${quote(up)}` : ''} }, async (file) => {`, ...indent(body), `}) // шаг: Сценарий с каждым файлом набора «${m[3]}»`]
  return { code: out.join('\n') }
}
/** The set a run per file goes over (changed by the block's chooser). */
export const fileSetOf = (code: string) => /^\s*await\s+qa\.eachFile\(\{ set: '((?:\\.|[^'])*)'/m.exec(code)?.[1]?.replace(/\\(.)/g, '$1')
export const setFileSet = (code: string, set: string) =>
  code.replace(/^(\s*await\s+qa\.eachFile\(\{ set: )'(?:\\.|[^'])*'/m, `$1${quote(set)}`).replace(/(\/\/ шаг: Сценарий с каждым файлом набора «)[^»]*(»)/, `$1${set}$2`)
