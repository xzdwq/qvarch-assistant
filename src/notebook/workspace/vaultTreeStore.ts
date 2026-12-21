import { shallowRef } from 'vue'
import { filesOf, type VaultNode } from '@shared/vault'

/** The vault's tree as the page has it (and every note path in it), read again after each change. */
export const tree = shallowRef<VaultNode[]>([])
export const files = shallowRef<string[]>([])

let running: Promise<void> | undefined
let queued: Promise<void> | undefined
async function readTree(): Promise<void> {
  tree.value = await window.qa.vaultTree()
  files.value = filesOf(tree.value)
}
/**
 * The tree read anew. Asked while a read goes on (it may have started before the change asked for): one more read
 * after it, shared by every caller meanwhile — a burst of changes reads the tree twice, not once per change.
 */
export function loadTree(): Promise<void> {
  if (!running) return (running = readTree().finally(() => (running = undefined)))
  return (queued ??= running
    .catch(() => undefined)
    .then(() => {
      queued = undefined
      return loadTree()
    }))
}
