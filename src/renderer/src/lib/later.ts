/** Work put off and still pending when the window goes (reload, close): done then, at the latest. */
const pendingOnLeave = new Set<() => void>()
let leaveHooked = false
function hookLeave(): void {
  if (leaveHooked) return
  leaveHooked = true
  const flushAll = (): void => [...pendingOnLeave].forEach((f) => f())
  window.addEventListener('pagehide', flushAll)
  window.addEventListener('beforeunload', flushAll)
}

export interface Debounced<A extends unknown[]> {
  (...args: A): void
  /** The pending call made now (nothing pending — nothing done). */
  flush(): void
}

/**
 * `fn` called `delay` ms after the last call, with its arguments (a drag's every move — one write when it stops);
 * still pending when the window goes — called then.
 */
export function debounced<A extends unknown[]>(fn: (...args: A) => void, delay: number): Debounced<A> {
  let timer: ReturnType<typeof setTimeout> | undefined
  let last: A | undefined
  const flush = (): void => {
    clearTimeout(timer)
    timer = undefined
    pendingOnLeave.delete(flush)
    if (!last) return
    const args = last
    last = undefined
    fn(...args)
  }
  hookLeave()
  return Object.assign(
    (...args: A): void => {
      last = args
      clearTimeout(timer)
      timer = setTimeout(flush, delay)
      pendingOnLeave.add(flush)
    },
    { flush },
  )
}
