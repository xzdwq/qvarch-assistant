import { ref, watch } from 'vue'
import { formatNetwork, type NetworkProfile } from '@shared/browser/networkThrottle'
import { remoteError } from '@shared/remoteError'

/**
 * The block's network limit on its tabs' pages: put on each page as soon as its loading starts (its first request is
 * slow too) and on every tab again when the choice changes. A page is told once per choice.
 */
export function useNetworkThrottle(initial: NetworkProfile | undefined, pages: () => Array<number | undefined>) {
  const network = ref<NetworkProfile | undefined>(initial)
  const error = ref('')
  /** The page → the limit it was told (its text; '' — none). */
  const told = new Map<number, string>()
  const text = () => (network.value ? formatNetwork(network.value) : '')

  /** The page told the current limit, unless it knows it already (a page never limited needs nothing). */
  async function ensure(wc: number | undefined): Promise<void> {
    if (wc === undefined) return
    const want = text()
    if ((told.get(wc) ?? '') === want) return
    told.set(wc, want)
    try {
      await window.qa.nbThrottle(wc, want)
      error.value = ''
    } catch (e) {
      told.delete(wc)
      error.value = remoteError(e)
    }
  }
  watch(network, () => {
    for (const wc of pages()) void ensure(wc)
  })
  return { network, error, ensure }
}
