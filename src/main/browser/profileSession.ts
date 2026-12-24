import { app, session, type Session } from 'electron'
import { existsSync } from 'node:fs'
import { basename, extname, join } from 'node:path'
import type { BrowserEmit } from '../../shared/browser'
import { BROWSER_PARTITION } from '../../shared/browser/constants'
import { permissionAllowed } from '../../shared/browser/permissions'
import { SOURCE_SCHEME } from '../viewSource'

/** The browser's profile (its cookies, sign-ins, storage): the section's tabs, the notes' browsers, a run «as the person». */
export function browserSession(): Session {
  return session.fromPartition(BROWSER_PARTITION)
}

/** The app's own pages in the browser (the source viewer) — not a site. */
const isOwnPage = (url: string) => url.startsWith(`${SOURCE_SCHEME}:`)

/**
 * A page's permission asked: by the rule table (shared/browser/permissions.ts) and the browser's setting as it is now;
 * a link to another application (mailto:, tel:… — Chromium's «openExternal») — as `mayOpenApp` answers.
 */
export function guardPermissions(ses: Session, sitesAllowed: () => boolean, mayOpenApp: (pageUrl: string, url: string) => Promise<boolean>): void {
  ses.setPermissionRequestHandler((_wc, perm, cb, details) => {
    if (perm === 'openExternal') return void mayOpenApp(details.requestingUrl ?? '', 'externalURL' in details ? (details.externalURL ?? '') : '').then(cb, () => cb(false))
    cb(permissionAllowed(perm, isOwnPage(details.requestingUrl ?? ''), sitesAllowed()))
  })
}

/** Downloads go to the system's Downloads folder (a name taken — numbered), their progress told to the window. */
export function keepDownloads(ses: Session, emit: BrowserEmit): void {
  /** The names of the downloads going on: such a file is not on the disk yet under its own name (Windows — any case). */
  const going = new Set<string>()
  const taken = (path: string) => going.has(path.toLowerCase()) || existsSync(path)
  ses.on('will-download', (_e, item) => {
    const dir = app.getPath('downloads')
    const name = item.getFilename() || 'download'
    let path = join(dir, name)
    for (let n = 1; taken(path); n++) path = join(dir, `${basename(name, extname(name))} (${n})${extname(name)}`)
    going.add(path.toLowerCase())
    item.setSavePath(path)
    emit('download', { name: basename(path), path, state: 'progress' })
    item.once('done', (_ev, state) => {
      going.delete(path.toLowerCase())
      emit('download', { name: basename(path), path, state })
    })
  })
}
