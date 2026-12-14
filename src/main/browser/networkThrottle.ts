import type { WebContents } from 'electron'
import { networkConditions, type NetworkProfile } from '../../shared/browser/networkThrottle'

/**
 * A page's network held back over its DevTools protocol (attached here when no one had it). The Network domain is
 * turned on first — the conditions hold only while it is on; the caller keeps it on while the page is limited.
 */
export async function applyNetwork(wc: WebContents, profile: NetworkProfile | undefined): Promise<void> {
  if (wc.isDestroyed()) return
  const dbg = wc.debugger
  if (!dbg.isAttached()) dbg.attach('1.3')
  if (profile) await dbg.sendCommand('Network.enable')
  await dbg.sendCommand('Network.emulateNetworkConditions', networkConditions(profile))
}
