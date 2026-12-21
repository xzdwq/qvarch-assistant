import { ref } from 'vue'

/**
 * The whole window's scale (the title bar's chip), remembered: CSS zoom of the content only — the sections' areas, the
 * agent panel, the terminal's dock. Chromium's page zoom would be shared with the island (the same file:// origin), and
 * a zoomed title bar gets its drag areas computed wrong (the buttons at its right stop taking clicks).
 */
const ZOOM_KEY = 'qa.zoom'
export const APP_ZOOM = { min: 50, max: 200, step: 5 } as const

function readZoom(): number {
  try {
    const v = Number(localStorage.getItem(ZOOM_KEY))
    return v >= APP_ZOOM.min && v <= APP_ZOOM.max ? v : 100
  } catch {
    return 100
  }
}

/** The scale now, percent. */
export const appZoom = ref(readZoom())

/** The scale set (kept within its bounds, in its steps) and remembered. */
export function setAppZoom(z: number): void {
  appZoom.value = Math.min(APP_ZOOM.max, Math.max(APP_ZOOM.min, Math.round(z / APP_ZOOM.step) * APP_ZOOM.step))
  try {
    localStorage.setItem(ZOOM_KEY, String(appZoom.value))
  } catch {
    // not remembered — fine
  }
}
