/**
 * A note an agent names in its tools' `path`: a full path in the vault ("folder/Name") or just its name. A name
 * alone finds the one note so named in any folder; a path that is not there is never taken for another note silently,
 * and a whole rewrite never goes to a note the agent did not name by its full path.
 */

const NOTE_EXT = /\.(md|qboard)$/i

/** The path as written, made a vault path: "/" separated, no leading "/", ".md" when it has no note extension. */
export const notePathOf = (ref: string): string => {
  const p = ref.trim().replace(/\\/g, '/').replace(/^\/+/, '')
  return NOTE_EXT.test(p) ? p : `${p}.md`
}

export type NoteFound = { path: string } | { error: string }

const fileName = (p: string) => (p.split('/').pop() ?? p).toLowerCase()
const HOW = 'path — полный путь от корня блокнота: папка/Имя'

/** The ref looked up: the path it means, the file at it (case as on disk), the notes of that name elsewhere. */
function lookup(ref: string, files: readonly string[]) {
  const path = notePathOf(ref)
  const low = path.toLowerCase()
  const exact = files.find((f) => f.toLowerCase() === low)
  const alike = exact ? [] : files.filter((f) => fileName(f) === fileName(low))
  return { path, exact, alike, bare: !path.includes('/') }
}

/** Several notes of one name: which to take is the agent's to say. */
const ambiguous = (path: string, alike: readonly string[]) => `«${path}» — так названо несколько заметок: ${alike.join(', ')}. Укажи полный путь`

/** A note that must be there (to read, change, run): by its path, else (a name alone) the one note so named. */
export function existingNote(ref: string, files: readonly string[]): NoteFound {
  const l = lookup(ref, files)
  if (l.exact) return { path: l.exact }
  if (l.bare && l.alike.length === 1) return { path: l.alike[0] }
  if (l.bare && l.alike.length > 1) return { error: ambiguous(l.path, l.alike) }
  return { error: l.alike.length ? `Заметки «${l.path}» нет. Так названы: ${l.alike.join(', ')} — укажи полный путь` : `Заметки «${l.path}» нет (${HOW})` }
}

/**
 * A note a criterion's check is to run (it may not be there yet — written on a step): one that is there as
 * `existingNote` finds it; else the path as given.
 */
export function plannedNote(ref: string, files: readonly string[]): NoteFound {
  const found = existingNote(ref, files)
  if ('path' in found) return found
  const l = lookup(ref, files)
  return l.bare && l.alike.length > 1 ? found : { path: l.path }
}

/**
 * A note to write whole: there — its path; not there — a new one at the path, unless no folder was said and a note
 * of that name is elsewhere (it was most likely meant: rewritten whole, it would lose what is in it — so asked for
 * by its full path).
 */
export function noteToWrite(ref: string, files: readonly string[]): { path: string; created: boolean } | { error: string } {
  const l = lookup(ref, files)
  if (l.exact) return { path: l.exact, created: false }
  if (l.bare && l.alike.length)
    return { error: `Заметки «${l.path}» в корне нет, так названы: ${l.alike.join(', ')}. Существующую — полным путём (текст заменится целиком); новую — с папкой в path` }
  return { path: l.path, created: true }
}
