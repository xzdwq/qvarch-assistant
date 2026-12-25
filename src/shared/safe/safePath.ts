/**
 * How the window names a document of the safe and its pictures: the text, the editor and the run engine work with
 * them as with a note's, by these names — and whoever keeps things on the disk tells by them that they go encrypted
 * into the safe, never into the vault.
 */
const PREFIX = 'qa:safe:'
/** The path a document goes by in the window (no file of the vault can have it). */
export const safePath = (id: string): string => `${PREFIX}${id}`
/** The document a path is (none — an ordinary path). */
export const safeIdOf = (path: string | undefined): string | undefined => (path?.startsWith(PREFIX) ? path.slice(PREFIX.length) : undefined)
/** A key made of a document's path (what the window remembers by it is not to be written outside the safe). */
export const namesSafe = (key: string): boolean => key.includes(PREFIX)
export const isSafePath = (path: string | undefined): boolean => safeIdOf(path) !== undefined

const IMAGE = /^\.images\/safe\.([\w-]+)\.([\w-]+\.\w+)$/
/** A picture of a document as its text embeds it (the same form as a note's picture has). */
export const safeImageRel = (id: string, file: string): string => `.images/safe.${id}.${file}`
/** Whose picture it is and its file (none — a picture of the vault). */
export function safeImageOf(rel: string): { id: string; file: string } | undefined {
  const m = IMAGE.exec(rel)
  return m ? { id: m[1], file: m[2] } : undefined
}
