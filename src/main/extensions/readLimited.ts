/** An answer's bytes, no more than `max` of them (more — refused as soon as it is known, the rest not downloaded). */
export async function readLimited(r: Response, max: number): Promise<Uint8Array> {
  const tooBig = () => new Error(`Файл больше ${Math.round(max / 1024 / 1024)} МБ`)
  if (Number(r.headers.get('content-length')) > max) {
    await r.body?.cancel()
    throw tooBig()
  }
  const parts: Uint8Array[] = []
  let size = 0
  const reader = r.body?.getReader()
  for (let p = await reader?.read(); p && !p.done; p = await reader?.read()) {
    size += p.value.byteLength
    if (size > max) {
      await reader?.cancel()
      throw tooBig()
    }
    parts.push(p.value)
  }
  const out = new Uint8Array(size)
  let at = 0
  for (const p of parts) {
    out.set(p, at)
    at += p.byteLength
  }
  return out
}
