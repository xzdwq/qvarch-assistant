/**
 * Chromium's command-line switches the person sets for the app (Настройки → Браузер → «Флаги Chromium»): lines of
 * `--name` / `--name=value`, put on the command line before the app starts (they need a restart). The presets — a
 * registry of switches worth knowing, each turned on / off as its own line.
 */

/** A switch as Chromium takes it: its name (no dashes) and its value ('' — none). */
export interface ChromeSwitch {
  name: string
  value: string
}

/** A switch worth knowing: the line it puts, what it does. */
export interface SwitchPreset {
  line: string
  title: string
  hint: string
}

/** The presets, as shown in the settings. */
export const SWITCH_PRESETS: readonly SwitchPreset[] = [
  { line: '--in-process-gpu', title: 'Графика в основном процессе', hint: 'Без отдельного процесса GPU — когда защита рабочего места не даёт ему запуститься.' },
  { line: '--disable-gpu', title: 'Без ускорения видеокартой', hint: 'Страницы чёрные, мерцают или не рисуются — рисовать без видеокарты (медленнее).' },
  { line: '--disable-gpu-sandbox', title: 'GPU без песочницы', hint: 'Процесс GPU падает при запуске под антивирусом.' },
  { line: '--disable-quic', title: 'Без QUIC (HTTP/3)', hint: 'Сайты грузятся через раз за корпоративным прокси или фильтром.' },
  { line: '--disable-renderer-backgrounding', title: 'Фоновые вкладки не замедляются', hint: 'Таймеры и сценарии в скрытых вкладках идут с полной скоростью (больше нагрузка).' },
  { line: '--enable-features=WebContentsForceDark', title: 'Тёмные страницы', hint: 'Светлые сайты перекрашиваются в тёмные (иногда с ошибками в цветах).' },
  { line: '--js-flags=--max-old-space-size=4096', title: 'Больше памяти для JS страниц', hint: 'Тяжёлые страницы падают с нехваткой памяти — до 4 ГБ на страницу.' },
]

/** Switches whose values are lists (`a,b`) — several lines of one add up. */
const LIST_SWITCHES = new Set(['enable-features', 'disable-features', 'enable-blink-features', 'disable-blink-features'])

/** One token of a line: `--name`, `--name=value` (one dash, none — taken too). */
const TOKEN = /^-{0,2}([a-z0-9][a-z0-9-]*)(?:=(.*))?$/i

/** The switches the lines give (lists merged, a repeated one — the last value) and the tokens not understood. */
export function parseSwitches(text: string): { switches: ChromeSwitch[]; bad: string[] } {
  const byName = new Map<string, ChromeSwitch>()
  const bad: string[] = []
  for (const raw of text.split(/\r?\n/)) {
    const line = raw.trim()
    if (!line || line.startsWith('#')) continue
    for (const token of line.split(/\s+/)) {
      const m = TOKEN.exec(token)
      if (!m) {
        bad.push(token)
        continue
      }
      const name = m[1].toLowerCase()
      const value = m[2] ?? ''
      const had = byName.get(name)
      if (had && LIST_SWITCHES.has(name)) had.value = [...new Set([...had.value.split(','), ...value.split(',')].filter(Boolean))].join(',')
      else {
        // (a repeated plain one: the last wins, at its first place)
        if (had) had.value = value
        else byName.set(name, { name, value })
      }
    }
  }
  return { switches: [...byName.values()], bad }
}

/** The lines' switches as one comparable text (the same switches written another way — the same text). */
export function switchesKey(text: string): string {
  return parseSwitches(text)
    .switches.map((s) => (s.value ? `--${s.name}=${s.value}` : `--${s.name}`))
    .sort()
    .join(' ')
}

/** The lines without empty ones at the ends. */
const lines = (text: string): string[] => text.split(/\r?\n/).map((l) => l.trim())

/** A preset's line is in the text (as a line of its own). */
export function hasSwitchLine(text: string, line: string): boolean {
  return lines(text).includes(line)
}

/** A preset's line put into the text (at the end) or taken out of it. */
export function withSwitchLine(text: string, line: string, on: boolean): string {
  const rest = lines(text).filter((l) => l && l !== line)
  return (on ? [...rest, line] : rest).join('\n')
}
