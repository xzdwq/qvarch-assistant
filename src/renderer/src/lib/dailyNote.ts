import { DAILY_DIR, dailyNoteName, dailyNotePath, dailyNoteText } from '@nb/domain/dailyNote'
import { openNote } from './mentions'

/** Is the note on disk (asked of the disk: the tree may not be read yet — a second note of the day would be made). */
const onDisk = (path: string) =>
  window.qa.vaultRead(path).then(
    () => true,
    () => false,
  )

/** A day's note opened in the notebook (made the first time: its folder too; one named the old way — `yyyy-mm-dd` — is kept). */
export async function openDailyNote(day: string): Promise<void> {
  const path = dailyNotePath(day)
  const old = `${DAILY_DIR}/${day}.md`
  if (await onDisk(path)) return openNote(path)
  if (await onDisk(old)) return openNote(old)
  await openNote(await window.qa.vaultCreate(DAILY_DIR, 'note', dailyNoteName(day), dailyNoteText(day)))
}
