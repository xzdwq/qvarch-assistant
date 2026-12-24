/// <reference lib="dom" />
import type { LogLevel } from '../../shared/extensions/workerProtocol'

/**
 * The console of an extension's page script: the page's own, and each line told to the extension's log too (`tell`) —
 * as words, since what a script prints cannot leave the page as it is. Runs in the site's world — sent there as its
 * text (`toString`): it must use nothing from outside itself.
 */
export function pageConsole(tell?: (level: LogLevel, text: string) => void): Console {
  const real = window.console
  const TEXT_MAX = 20_000
  const show = (v: unknown): string => {
    if (typeof v === 'string') return v
    if (v instanceof Error) return `${v.name}: ${v.message}`
    if (v instanceof Element) return `<${v.tagName.toLowerCase()}${v.id && `#${v.id}`}${[...v.classList].map((c) => `.${c}`).join('')}>`
    try {
      return JSON.stringify(v) ?? String(v)
    } catch {
      return String(v)
    }
  }
  const line =
    (print: (...a: unknown[]) => void, level: LogLevel) =>
    (...a: unknown[]): void => {
      print(...a)
      try {
        tell?.(level, a.map(show).join(' ').slice(0, TEXT_MAX))
      } catch {
        // (a value that cannot be said: the page's console has it)
      }
    }
  return { ...real, log: line(real.log, 'log'), info: line(real.info, 'log'), debug: line(real.debug, 'log'), warn: line(real.warn, 'warn'), error: line(real.error, 'error') }
}
