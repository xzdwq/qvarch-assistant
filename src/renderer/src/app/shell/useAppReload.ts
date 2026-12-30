import { ref } from 'vue'

/** The notes' saving is waited for this long at most. */
const SAVE_MS = 1500
/** A turn of the icon: something is happening. */
const TURN_MS = 450

/** One for the window: the menu's icon turns whoever asked for it (the menu, the search). */
const reloading = ref(false)

/** The window reloaded (as F5 in a browser): the notes' typing is saved first. */
export function useAppReload() {
  async function reload(): Promise<void> {
    if (reloading.value) return
    reloading.value = true
    try {
      const { saveAll } = await import('../../lib/notebook')
      await Promise.race([saveAll(), new Promise((r) => setTimeout(r, SAVE_MS))])
    } catch {
      // reload anyway
    }
    await new Promise((r) => setTimeout(r, TURN_MS))
    // by the main process: the window itself never navigates (a guard against files dropped on it)
    window.qa.command('reload')
  }
  return { reloading, reload }
}
