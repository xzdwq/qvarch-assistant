/**
 * A text file as a printable page: its bytes read in their encoding (a BOM — UTF-8 / UTF-16; else UTF-8 when it is
 * valid, else Windows-1251), the text put into an HTML page of A4 (escaped, the lines kept, long ones wrapped).
 */

/** The text of a file's bytes. */
export function decodeText(bytes: Uint8Array): string {
  const [a, b, c] = bytes
  if (a === 0xef && b === 0xbb && c === 0xbf) return new TextDecoder('utf-8').decode(bytes.subarray(3))
  if (a === 0xff && b === 0xfe) return new TextDecoder('utf-16le').decode(bytes.subarray(2))
  if (a === 0xfe && b === 0xff) return new TextDecoder('utf-16be').decode(bytes.subarray(2))
  try {
    return new TextDecoder('utf-8', { fatal: true }).decode(bytes)
  } catch {
    return new TextDecoder('windows-1251').decode(bytes)
  }
}

const escapeHtml = (s: string): string => s.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;')

/** The page that prints the text (monospace; the paper and margins are the print's). */
export function textPageHtml(text: string, title: string): string {
  return `<!doctype html><html><head><meta charset="utf-8"><title>${escapeHtml(title)}</title><style>
html, body { margin: 0; background: #fff; color: #000; }
pre { margin: 0; font: 10pt/1.35 Consolas, 'Courier New', monospace; white-space: pre-wrap; overflow-wrap: anywhere; tab-size: 4; }
</style></head><body><pre>${escapeHtml(text.replace(/\r\n?/g, '\n'))}</pre></body></html>`
}

/** The page that prints a picture (a file beside it): fitted into one page, centred. */
export function imagePageHtml(fileName: string): string {
  return `<!doctype html><html><head><meta charset="utf-8"><style>
html, body { margin: 0; background: #fff; }
body { height: 100vh; display: flex; align-items: center; justify-content: center; }
img { display: block; max-width: 100%; max-height: calc(100vh - 2px); object-fit: contain; }
</style></head><body><img src="${encodeURI(fileName)}"></body></html>`
}
