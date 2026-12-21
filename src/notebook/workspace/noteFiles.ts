import { forgetRuns, moveRuns } from '@nb/engine'
import { forgetUnder, saveUnder } from './noteDocs'
import { closeEverywhere } from './paneLayout'
import { remap } from './noteSync'
import { relinkAfterMove } from './wikiRelink'
import { files, loadTree } from './vaultTreeStore'

/**
 * A note or folder renamed, moved, deleted — by the tree or by an agent alike: the pending typing written first (a late
 * save would bring the old file back), the open tabs and the runs follow, the links to it follow its new name.
 */

/** Moved to `dir` (and / or renamed): its new path. */
export async function moveVaultItem(path: string, dir: string, name?: string): Promise<string> {
  const before = files.value
  await saveUnder(path)
  const to = await window.qa.vaultMove(path, dir, name)
  remap(path, to)
  moveRuns(path, to)
  await loadTree()
  await relinkAfterMove(path, to, before)
  return to
}

/** To the recycle bin: its tabs closed, nothing pending writes it back, its runs forgotten. */
export async function removeVaultItem(path: string): Promise<void> {
  closeEverywhere(path)
  forgetUnder(path)
  await window.qa.vaultDelete(path)
  forgetRuns(path)
  await loadTree()
}
