/**
 * Something looked for again and again until it is there (what has no event of its own to wait on: a part the window
 * makes when its section is first shown). Not in time, or stopped — said.
 */
export function waitFor<T>(get: () => T | undefined, o: { timeoutMs: number; stepMs: number; signal?: AbortSignal; what?: string }): Promise<T> {
  return new Promise((resolve, reject) => {
    const t0 = Date.now()
    const look = () => {
      if (o.signal?.aborted) return reject(new Error('Остановлено'))
      const v = get()
      if (v !== undefined) return resolve(v)
      if (Date.now() - t0 >= o.timeoutMs) return reject(new Error(`${o.what ?? 'Не дождался'} за ${Math.round(o.timeoutMs / 1000)} с`))
      setTimeout(look, o.stepMs)
    }
    look()
  })
}
