import { app, WebContentsView, type BrowserWindow } from 'electron'
import { mkdirSync, readFileSync, writeFileSync } from 'node:fs'
import { join } from 'node:path'
import { sleep, type Step } from './step'
import { filesStep, hoverDump, inputStep, moveStep, strokesStep, visiblePage } from './windowInput'
import { layerStep, panelStep, watchPanel } from './ownPages'

/**
 * Development only (QA_SNAP=<out dir>, QA_SNAP_HOME=<a copy of the user data>): pictures of the windows, never
 * shown on screen — each step runs some script in a window, waits, and saves that window as <name>.png.
 * Steps come from QA_SNAP_STEPS (a JSON file, see Step). Loaded by the main process only when QA_SNAP is set.
 */
export async function runSnap(out: string, main: BrowserWindow, island?: BrowserWindow): Promise<void> {
  mkdirSync(out, { recursive: true })
  const raw = JSON.parse(readFileSync(process.env.QA_SNAP_STEPS ?? '', 'utf8').replace(/^\uFEFF/, '')) as Step | Step[]
  const steps: Step[] = Array.isArray(raw) ? raw : [raw]
  const ready = (w: BrowserWindow) => (w.webContents.isLoading() ? new Promise<void>((r) => w.webContents.once('did-finish-load', () => r())) : Promise.resolve())
  for (const w of [main, island]) w?.webContents.setBackgroundThrottling(false)
  await ready(main)
  if (island) await ready(island)
  // no transitions: a hidden window may never finish one (and Vue waits for it between sections)
  for (const w of [main, island]) await w?.webContents.insertCSS('*, *::before, *::after { transition: none !important; animation-duration: 0s !important }')
  // QA_SNAP_SHOW: the main window is drawn for real (the browser's pages paint only in a shown window) — fully
  // transparent, clicks pass through it, no focus, no taskbar button: nothing appears, nothing is taken from the user
  if (process.env.QA_SNAP_SHOW) {
    main.setSkipTaskbar(true)
    main.setOpacity(0)
    main.setIgnoreMouseEvents(true)
    main.showInactive()
  }
  await sleep(1500)
  const log: string[] = []
  const panel = watchPanel()
  for (const s of steps) {
    const w = s.win === 'island' ? island : main
    if (!w) continue
    try {
      if (s.w && s.h) w.setContentSize(s.w, s.h)
      if (s.js) {
        const r = await w.webContents.executeJavaScript(s.js, true)
        if (s.save) writeFileSync(join(out, `${s.name}.json`), JSON.stringify(r))
        else log.push(`${s.name}: ${JSON.stringify(r)}`)
      }
      if (s.layer) await layerStep(main, s.name, s.layer, log)
      if (s.panel) await panelStep(panel, main, s.name, s.panel, log)
      if (s.hover) writeFileSync(join(out, `${s.name}.hover.json`), JSON.stringify(await hoverDump(w, s.hover.selector, s.hover.js)))
      if (s.move) await moveStep(w, s.name, s.move, log)
      if (s.strokes) await strokesStep(w, s.name, s.strokes, log)
      if (s.vfiles) await filesStep(w, s.name, s.vfiles, log)
      if (s.vinput || s.minput) await inputStep(w, s.name, s, log)
      if (s.vjs) {
        const v = visiblePage(w)
        log.push(`${s.name} (page): ${v ? JSON.stringify(await v.webContents.executeJavaScript(s.vjs, true)) : 'no page'}`)
      }
      await sleep(s.wait ?? 700)
      const img = await w.webContents.capturePage()
      writeFileSync(join(out, `${s.name}.png`), img.toPNG())
      // the browser's pages are views of their own (not in the window's picture): each visible one apart
      for (const [i, v] of w.contentView.children.entries()) {
        if (!(v instanceof WebContentsView) || !v.getVisible()) continue
        const b = v.getBounds()
        writeFileSync(join(out, `${s.name}.view${i}.png`), (await v.webContents.capturePage()).toPNG())
        log.push(`${s.name}: view${i} at ${b.x},${b.y} ${b.width}x${b.height}`)
      }
    } catch (e) {
      log.push(`${s.name}: ERROR ${e instanceof Error ? e.message : String(e)}`)
    }
  }
  writeFileSync(join(out, 'log.txt'), log.join('\n'))
  app.exit(0)
}
