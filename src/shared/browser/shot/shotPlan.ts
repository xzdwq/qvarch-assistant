/**
 * A page's picture («Снимок страницы»): what is taken, how big a picture may be, the pieces it is taken in, the lines
 * of the address over it, the file's name.
 */
export const SHOT_AREAS = ['view', 'page'] as const
export type ShotArea = (typeof SHOT_AREAS)[number]

/** A page taken: its pieces (PNG) from the top down, each at its place (the picture's px). */
export interface PageShot {
  url: string
  title: string
  parts: Array<{ png: Uint8Array; y: number }>
  /** The picture's px per px of the page (the address over it is drawn as large as the page's own text). */
  scale: number
  /** The page goes on below: longer than a picture may be. */
  cut: boolean
}

/** The longest side of a picture, px (a canvas has at most 32767: room for the address left). */
export const SHOT_MAX_SIDE = 32000
/** The most px in a picture: more takes too much memory to draw and to put on the clipboard. */
export const SHOT_MAX_AREA = 100_000_000
/** The smallest scale a long page is made smaller to; longer still — cut. */
const MIN_SCALE = 0.75
/** The scale's step and the pieces' (px of the page): a piece's edge falls on a whole px of the picture. */
const SCALE_STEP = 0.05
const PIECE_STEP = 40
/** A piece's height, the picture's px: Chromium draws at most 16384 at once (lower down it repeats the picture). */
const PIECE_MAX = 8000

export interface ShotPlan {
  /** The picture's px per px of the page. */
  scale: number
  width: number
  pieces: Array<{ y: number; h: number }>
  cut: boolean
}
/** How a page of this size (px of the screen's layout) is taken on a screen of this density. */
export function planShot(size: { w: number; h: number }, density: number): ShotPlan {
  const w = Math.max(1, Math.floor(size.w))
  const h = Math.max(1, Math.floor(size.h))
  const fits = Math.min(SHOT_MAX_SIDE / h, SHOT_MAX_SIDE / w, Math.sqrt(SHOT_MAX_AREA / (w * h)))
  const lowest = Math.min(density, MIN_SCALE)
  // (made smaller — by whole steps: the pieces meet on whole px)
  const scale = fits >= density ? density : Math.max(lowest, Math.floor(fits / SCALE_STEP + 1e-6) * SCALE_STEP)
  const width = Math.min(w, Math.floor(SHOT_MAX_SIDE / scale))
  const height = Math.min(h, Math.floor(SHOT_MAX_SIDE / scale), Math.floor(SHOT_MAX_AREA / (width * scale * scale)))
  const piece = Math.max(PIECE_STEP, Math.floor(PIECE_MAX / scale / PIECE_STEP) * PIECE_STEP)
  const pieces: ShotPlan['pieces'] = []
  for (let y = 0; y < height; y += piece) pieces.push({ y, h: Math.min(piece, height - y) })
  return { scale, width, pieces, cut: height < h || width < w }
}

/** The address broken into lines of `perLine` characters; past `max` lines its end is cut («…»). */
export function addressLines(url: string, perLine: number, max = 12): string[] {
  const n = Math.max(1, Math.floor(perLine))
  const lines: string[] = []
  for (let i = 0; i < url.length && lines.length <= max; i += n) lines.push(url.slice(i, i + n))
  if (lines.length <= max) return lines
  return [...lines.slice(0, max - 1), `${lines[max - 1].slice(0, n - 1)}…`]
}

const two = (n: number) => String(n).padStart(2, '0')
/** The picture's file name: the site (a page of none — its title), the day and the time. */
export function shotFileName(shot: Pick<PageShot, 'url' | 'title'>, at: Date): string {
  let host = ''
  try {
    host = new URL(shot.url).host
  } catch {
    // no address: the title
  }
  const name = (host || shot.title).replace(/[\\/:*?"<>|\s]+/g, ' ').trim().slice(0, 80) || 'страница'
  return `${name} ${at.getFullYear()}-${two(at.getMonth() + 1)}-${two(at.getDate())} ${two(at.getHours())}-${two(at.getMinutes())}-${two(at.getSeconds())}.png`
}
