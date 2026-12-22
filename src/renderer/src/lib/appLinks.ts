import { parseNoteLink } from '@shared/noteEvents'
import { parseDirLink } from '@shared/notebook/links'
import { openDocLink } from '@nb/workspace/docLinks'
import { onAppLink, openUrl } from './links'
import { openDay } from './views'
import { jiraSite } from './noteEvents'

/**
 * The app's own links (`qvarch://…`) wherever they are clicked — a note, a chat: a shared note (joined by its code when
 * not here), a Jira task (in the browser), an event (in Моя работа), a folder of the computer (in the explorer).
 */
let on = false
export function startAppLinks(): void {
  if (on) return
  on = true
  onAppLink('doc', openDocLink)
  onAppLink('jira', (url) => {
    const l = parseNoteLink(url)
    if (l?.kind === 'jira' && jiraSite.value) openUrl(`${jiraSite.value.replace(/\/$/, '')}/browse/${l.key}`)
  })
  onAppLink('event', (url) => {
    const l = parseNoteLink(url)
    if (l?.kind === 'event') openDay(l.day, l.id)
  })
  // (a folder of the computer — in the system's explorer; a file there is shown in its folder, never run)
  onAppLink('dir', (url) => {
    const path = parseDirLink(url)
    if (path) void window.qa.placeOpen(path).catch(() => alert(`Папки нет на этом компьютере: ${path}`))
  })
}
