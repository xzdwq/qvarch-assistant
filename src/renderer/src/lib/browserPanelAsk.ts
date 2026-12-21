import { shallowRef } from 'vue'
import type { PanelMode } from '@shared/browser/sidePanel'

/**
 * A side panel of the browser asked for from elsewhere (an agent ran its check / its inspector): the browser's screen
 * opens it — now if it is shown, else when it is first opened. The section is not switched: the person stays where
 * they are.
 */
export const askedPanel = shallowRef<{ mode: PanelMode; at: number }>()
export const askBrowserPanel = (mode: PanelMode): void => void (askedPanel.value = { mode, at: Date.now() })
