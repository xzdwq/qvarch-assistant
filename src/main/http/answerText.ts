/** An answer's text: a big one is cut (the window would choke on it); `size` — of the whole answer. */
const TEXT_LIMIT = 5 * 1024 * 1024
export const bodyText = (bytes: Buffer, size: number): string => bytes.subarray(0, TEXT_LIMIT).toString('utf8') + (size > Math.min(bytes.length, TEXT_LIMIT) ? '\n…(обрезано)' : '')
/** An error's words with what is under them («fetch failed» alone says nothing). */
export function reasonOf(e: unknown): string {
  if (!(e instanceof Error)) return String(e)
  const cause = e.cause instanceof Error ? (e.cause as Error & { code?: string }) : undefined
  return cause ? `${e.message} — ${cause.message || cause.code}` : e.message
}
