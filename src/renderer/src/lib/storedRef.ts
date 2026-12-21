import { ref, watch, type Ref } from 'vue'
import { debounced } from './later'

/** A JSON value from localStorage; `fallback` when missing, unreadable, not `accept`ed or storage is unavailable. */
export function readStored<T>(key: string, fallback: T, accept: (v: unknown) => v is T = (v): v is T => v != null): T {
  try {
    const v = JSON.parse(localStorage.getItem(key) ?? 'null') as unknown
    return accept(v) ? v : fallback
  } catch {
    return fallback
  }
}

/** Saves a JSON value; without storage it is just not remembered. */
export function writeStored(key: string, value: unknown): void {
  try {
    localStorage.setItem(key, JSON.stringify(value))
  } catch {
    // not remembered — fine
  }
}

/** A plain string from localStorage (not JSON); undefined when missing or storage is unavailable. */
export function readStoredText(key: string): string | undefined {
  try {
    return localStorage.getItem(key) ?? undefined
  } catch {
    return undefined
  }
}

/** Saves a plain string; without storage it is just not remembered. */
export function writeStoredText(key: string, value: string): void {
  try {
    localStorage.setItem(key, value)
  } catch {
    // not remembered — fine
  }
}

/** A stored value of the same shape as the default (a list for a list, a number for a number); no default — any. */
const sameShape =
  <T>(initial: T) =>
  (v: unknown): v is T =>
    v != null && (initial === undefined || (typeof v === typeof initial && Array.isArray(v) === Array.isArray(initial)))

/**
 * A ref kept in localStorage under `key`: starts with the value kept there (of the default's shape — else the
 * default), written on every change.
 */
export function storedRef<T>(key: string, initial: T, deep = false, accept: (v: unknown) => v is T = sameShape(initial)): Ref<T> {
  const r = ref(readStored(key, initial, accept)) as Ref<T>
  watch(r, (v) => writeStored(key, v), { deep })
  return r
}

/** How long a kept layout waits after its last change before it is written (a drag's moves — one write). */
export const STORE_DELAY_MS = 300

/**
 * A reactive object kept in localStorage under `key`: written once its changes stop for `delay` ms (a pane dragged
 * writes when the drag ends, not on every move); a write still pending when the window goes is made then.
 */
export function storeLater(key: string, source: object, delay = STORE_DELAY_MS): void {
  const write = debounced(() => writeStored(key, source), delay)
  watch(source, () => write(), { deep: true })
}

/** A plain object (not null, not an array) — the shape most stored settings have. */
export { isRecord } from '@shared/guards'
