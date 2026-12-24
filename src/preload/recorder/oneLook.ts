/**
 * One look at a page: many questions asked at once, nothing of the page changing meanwhile (no script of its runs) —
 * so what is read of it (a text, a name, who is alike) is read once and kept till the look ends. Without it every
 * element's locator would read the whole page anew: minutes on a board of cards, the page dead all that time.
 */
let depth = 0
const kept = new Set<Map<unknown, unknown>>()

/** Asked in one look (looks inside it are its part); `ask` must not wait for anything. */
export function oneLook<T>(ask: () => T): T {
  depth++
  try {
    return ask()
  } finally {
    // (the elements let go: they may leave the page)
    if (!--depth) {
      for (const m of kept) m.clear()
      kept.clear()
    }
  }
}
/** A reading done once a look for the same arguments; out of a look — every time. */
export function perLook<A extends readonly unknown[], T>(read: (...args: A) => T): (...args: A) => T {
  const known = new Map<unknown, unknown>()
  return (...args) => {
    if (!depth) return read(...args)
    kept.add(known)
    let at = known
    for (const a of args) {
      let next = at.get(a) as Map<unknown, unknown> | undefined
      if (!next) at.set(a, (next = new Map()))
      at = next
    }
    if (!at.has(DONE)) at.set(DONE, read(...args))
    return at.get(DONE) as T
  }
}
/** Where a reading's result lies, after its arguments. */
const DONE = Symbol('done')
