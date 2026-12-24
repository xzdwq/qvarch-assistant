/**
 * What is shown for a key that may change while it is being read (a site, a file): one reading at a time; asked again
 * meanwhile, or the key changed — read once more. An answer for a key no longer the current one is dropped.
 */
export function latestLoad<K, T>(o: { key: () => K; read: (key: K) => Promise<T>; take: (value: T) => void }): () => Promise<void> {
  let busy = false
  let going = Promise.resolve()
  let again = false
  async function run(): Promise<void> {
    try {
      do {
        again = false
        const key = o.key()
        try {
          const value = await o.read(key)
          if (key === o.key()) o.take(value)
          else again = true
        } catch (e) {
          // (a failure matters only when nothing newer is asked)
          if (!again && key === o.key()) throw e
          again = true
        }
      } while (again)
    } finally {
      busy = false
    }
  }
  return () => {
    if (busy) again = true
    else {
      busy = true
      going = run()
    }
    return going
  }
}
