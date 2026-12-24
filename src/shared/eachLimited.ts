/**
 * `fn` done for each item, at most `limit` at once. The first failure starts no more items and is thrown once the
 * ones going have ended (nothing goes on behind the caller's back).
 */
export async function eachLimited<T>(items: readonly T[], limit: number, fn: (item: T) => Promise<void>): Promise<void> {
  let next = 0
  let failed: { e: unknown } | undefined
  const worker = async () => {
    while (!failed && next < items.length) {
      try {
        await fn(items[next++])
      } catch (e) {
        failed ??= { e }
      }
    }
  }
  await Promise.all(Array.from({ length: Math.min(limit, items.length) }, worker))
  if (failed) throw (failed as { e: unknown }).e
}
