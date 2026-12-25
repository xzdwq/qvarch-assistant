/**
 * What a file of the notes' media is, told by its first bytes (never by a name or an address): a picture (its
 * format) or a voice recording (WebM — what the notes' player and recorder use).
 */

export type MediaKind = 'image' | 'audio'
export interface Media {
  kind: MediaKind
  ext: string
}

const at = (b: Uint8Array, i: number, ...v: number[]) => v.every((x, k) => b[i + k] === x)

/** The signatures, each with what it is. */
const SIGNATURES: ReadonlyArray<{ is: (b: Uint8Array) => boolean; media: Media }> = [
  { is: (b) => at(b, 0, 0x89, 0x50, 0x4e, 0x47), media: { kind: 'image', ext: 'png' } },
  { is: (b) => at(b, 0, 0xff, 0xd8, 0xff), media: { kind: 'image', ext: 'jpg' } },
  { is: (b) => at(b, 0, 0x47, 0x49, 0x46, 0x38), media: { kind: 'image', ext: 'gif' } },
  { is: (b) => at(b, 0, 0x52, 0x49, 0x46, 0x46) && at(b, 8, 0x57, 0x45, 0x42, 0x50), media: { kind: 'image', ext: 'webp' } },
  { is: (b) => at(b, 0, 0x42, 0x4d), media: { kind: 'image', ext: 'bmp' } },
  // (EBML — a WebM / Matroska file)
  { is: (b) => at(b, 0, 0x1a, 0x45, 0xdf, 0xa3), media: { kind: 'audio', ext: 'webm' } },
]

/** What the bytes are (none — not a medium the notes show). */
export const mediaOf = (b: Uint8Array): Media | undefined => SIGNATURES.find((s) => s.is(b))?.media

/** A picture's format by its first bytes (none — not a picture). */
export const imageType = (b: Uint8Array): string | undefined => {
  const m = mediaOf(b)
  return m?.kind === 'image' ? m.ext : undefined
}

/** A picture or a recording taken into the app: no bigger than this. */
export const MAX_MEDIA = 30 * 1024 * 1024
/** A picture's format, checked before it is kept: too big, or not a picture — an error. */
export function pictureExt(b: Uint8Array): string {
  if (b.byteLength > MAX_MEDIA) throw new Error(`Изображение больше ${MAX_MEDIA / 1024 / 1024} МБ`)
  const ext = imageType(b)
  if (!ext) throw new Error('Это не изображение (поддерживаются PNG, JPEG, GIF, WebP, BMP)')
  return ext
}

/** A `data:` address's bytes (none — not one, or not base64). */
export function dataUrlBytes(url: string): Uint8Array | undefined {
  const m = /^data:[\w.+-]+\/[\w.+-]+(?:;[\w=.+-]+)*;base64,(.*)$/s.exec(url)
  if (!m) return undefined
  return Uint8Array.from(atob(m[1].replace(/\s/g, '')), (c) => c.charCodeAt(0))
}
