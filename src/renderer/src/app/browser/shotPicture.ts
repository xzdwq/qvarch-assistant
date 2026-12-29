import { addressLines, type PageShot } from '@shared/browser'
import { SHOT_MARK } from '@shared/browser/pageMarks'

/** The address over the picture, px of the page: its letters, a line, the space around. */
const FONT = 12
const LINE = 17
const PAD = 8

/** A page's pieces put together under a strip with its address: one PNG. */
export async function shotPicture(shot: PageShot): Promise<{ png: Uint8Array; width: number; height: number }> {
  const pieces = await Promise.all(shot.parts.map(async (p) => ({ y: p.y, img: await createImageBitmap(new Blob([new Uint8Array(p.png)], { type: 'image/png' })) })))
  try {
    const k = shot.scale
    const font = `${FONT * k}px Consolas, monospace`
    const width = Math.max(...pieces.map((p) => p.img.width))
    const page = Math.max(...pieces.map((p) => p.y + p.img.height))
    const canvas = document.createElement('canvas')
    const g = canvas.getContext('2d')
    if (!g) throw new Error('картинку не нарисовать')
    g.font = font
    const lines = addressLines(shot.url, (width - 2 * PAD * k) / g.measureText('0').width)
    const strip = Math.ceil((lines.length * LINE + 2 * PAD) * k)
    canvas.width = width
    canvas.height = strip + page
    // (a canvas given its size starts anew: the font set again)
    g.fillStyle = SHOT_MARK.bg
    g.fillRect(0, 0, width, strip)
    g.fillStyle = SHOT_MARK.line
    g.fillRect(0, strip - Math.ceil(k), width, Math.ceil(k))
    g.fillStyle = SHOT_MARK.text
    g.font = font
    g.textBaseline = 'middle'
    lines.forEach((l, i) => g.fillText(l, PAD * k, (PAD + (i + 0.5) * LINE) * k))
    for (const p of pieces) g.drawImage(p.img, 0, strip + p.y)
    const blob = await new Promise<Blob | null>((done) => canvas.toBlob(done, 'image/png'))
    if (!blob) throw new Error('страница слишком большая для снимка')
    return { png: new Uint8Array(await blob.arrayBuffer()), width, height: canvas.height }
  } finally {
    for (const p of pieces) p.img.close()
  }
}
