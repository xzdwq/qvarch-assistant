/** A request's body given to an extension at most, bytes. */
export const BODY_MAX = 256 * 1024

/** A piece of a request's body as Chromium gives it (a file is named, not read). */
export interface BodyPart {
  bytes?: Uint8Array
  file?: string
}

/** A request's body as text, its files left out, cut at `max` at a whole character (`bodyCut` says so). */
export function requestBody(parts: readonly BodyPart[] | undefined, max = BODY_MAX): { body?: string; bodyCut?: true } {
  const chunks = (parts ?? []).flatMap((p) => (p.bytes?.length ? [p.bytes] : []))
  if (!chunks.length) return {}
  const decoder = new TextDecoder()
  let body = ''
  let left = max
  for (const c of chunks) {
    body += decoder.decode(c.subarray(0, left), { stream: true })
    left -= c.length
    // (a character cut in two at the end is not flushed: it is left out)
    if (left < 0) return { body, bodyCut: true }
  }
  return { body: body + decoder.decode() }
}
