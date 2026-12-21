import { app, WebContentsView, type BrowserWindow } from 'electron'
import { writeFileSync } from 'node:fs'
import { join } from 'node:path'
import { sleep, type OwnPageInput, type Step } from './step'

/** The pages of their own a step looks into: the popovers' layer over the pages and the terminal's popped panel. */

/** The popovers' layer of this run: the view of the main window whose page is the layer's. */
const layerOf = (main: BrowserWindow): WebContentsView | undefined =>
  main.contentView.children.find((v): v is WebContentsView => v instanceof WebContentsView && v.webContents.getURL().endsWith('pop.html'))

export async function layerStep(main: BrowserWindow, name: string, l: NonNullable<Step['layer']>, log: string[]): Promise<void> {
  const v = layerOf(main)
  if (!v) return void log.push(`${name} layer: none`)
  const views = main.contentView.children
  const b = v.getBounds()
  log.push(`${name} layer: visible=${v.getVisible()} topmost=${views[views.length - 1] === v} box=${b.x},${b.y} ${b.width}x${b.height}`)
  if (l.compare) {
    const mine = await v.webContents.capturePage()
    const theirs = await main.webContents.capturePage(b)
    writeFileSync(join(process.env.QA_SNAP ?? '', `${name}.layer.png`), mine.toPNG())
    writeFileSync(join(process.env.QA_SNAP ?? '', `${name}.window.png`), theirs.toPNG())
    log.push(`${name} layer vs window: ${compareShots(mine, theirs)}`)
  }
  if (l.input)
    await drive(
      v.webContents,
      () => {
        const c = main.getContentBounds()
        const vb = v.getBounds()
        return { x: c.x + vb.x, y: c.y + vb.y }
      },
      name,
      l.input,
      log,
    )
  if (l.js) log.push(`${name} layer js: ${JSON.stringify(await v.webContents.executeJavaScript(l.js, true))}`)
  if (l.at) {
    const p = (await v.webContents.executeJavaScript(l.at, true)) as [number, number] | null
    if (!p) return void log.push(`${name} layer: no point`)
    const [x, y] = p.map(Math.round)
    v.webContents.sendInputEvent({ type: 'mouseMove', x, y })
    v.webContents.sendInputEvent({ type: 'mouseDown', x, y, button: 'left', clickCount: 1 })
    v.webContents.sendInputEvent({ type: 'mouseUp', x, y, button: 'left', clickCount: 1 })
    await sleep(400)
  }
}

/** Two pictures of the same box: the shift (±3 px) at which they match best, and the mean difference there (0–255). */
function compareShots(a: Electron.NativeImage, b: Electron.NativeImage): string {
  const sa = a.getSize()
  const sb = b.getSize()
  const pa = a.toBitmap()
  const pb = b.toBitmap()
  const w = Math.min(sa.width, sb.width)
  const h = Math.min(sa.height, sb.height)
  let best = { dx: 0, dy: 0, d: Infinity }
  let still = Infinity
  for (let dy = -3; dy <= 3; dy++)
    for (let dx = -3; dx <= 3; dx++) {
      let sum = 0
      let n = 0
      for (let y = 4; y < h - 4; y += 2)
        for (let x = 4; x < w - 4; x += 2) {
          const i = (y * sa.width + x) * 4
          const j = ((y + dy) * sb.width + (x + dx)) * 4
          for (let k = 0; k < 3; k++) sum += Math.abs(pa[i + k] - pb[j + k])
          n += 3
        }
      const d = sum / Math.max(1, n)
      if (dx === 0 && dy === 0) still = d
      if (d < best.d) best = { dx, dy, d }
    }
  return `sizes ${sa.width}x${sa.height} / ${sb.width}x${sb.height}, best shift ${best.dx},${best.dy}, mean diff ${best.d.toFixed(2)} (unshifted ${still.toFixed(2)})`
}

/**
 * Real input into a page of its own (the layer's, the terminal panel's), the page holding the keyboard: a press at a
 * point, typed text, a key, the wheel, a drag (`origin` — where the page's corner is on the screen: a real pointer's
 * screen point).
 */
async function drive(wc: Electron.WebContents, origin: () => { x: number; y: number }, name: string, input: OwnPageInput[], log: string[]): Promise<void> {
  wc.focus()
  for (const a of input) {
    // (a drag from the point: pressed, moved by [dx, dy] in steps with the button held, let go)
    if (a.at && a.drag) {
      const p = (await wc.executeJavaScript(a.at, true)) as [number, number] | null
      if (p) {
        const [x0, y0] = p.map(Math.round)
        // (the screen's point too, as a real pointer has it: where the page's corner is, the point)
        const o = origin()
        const g = (x: number, y: number) => ({ x, y, globalX: o.x + x, globalY: o.y + y })
        wc.sendInputEvent({ type: 'mouseMove', ...g(x0, y0) })
        wc.sendInputEvent({ type: 'mouseDown', ...g(x0, y0), button: 'left', clickCount: 1 })
        for (let k = 1; k <= 10; k++) {
          wc.sendInputEvent({ type: 'mouseMove', ...g(Math.round(x0 + (a.drag[0] * k) / 10), Math.round(y0 + (a.drag[1] * k) / 10)), modifiers: ['leftbuttondown'] })
          await sleep(30)
        }
        wc.sendInputEvent({ type: 'mouseUp', ...g(x0 + a.drag[0], y0 + a.drag[1]), button: 'left', clickCount: 1 })
      }
    }
    // (a point with a wheel: the wheel turned there, no press)
    if (a.at && !a.wheel && !a.drag) {
      const p = (await wc.executeJavaScript(a.at, true)) as [number, number] | null
      if (!p) log.push(`${name}: no point ${a.at.slice(0, 60)}`)
      else {
        const [x, y] = p.map(Math.round)
        wc.sendInputEvent({ type: 'mouseMove', x, y })
        wc.sendInputEvent({ type: 'mouseDown', x, y, button: 'left', clickCount: 1 })
        wc.sendInputEvent({ type: 'mouseUp', x, y, button: 'left', clickCount: 1 })
      }
    }
    if (a.type) for (const ch of a.type) wc.sendInputEvent({ type: 'char', keyCode: ch })
    // (the wheel turned at the last point: `wheel` px down)
    if (a.wheel && a.at) {
      const p = (await wc.executeJavaScript(a.at, true)) as [number, number] | null
      if (p) wc.sendInputEvent({ type: 'mouseWheel', x: Math.round(p[0]), y: Math.round(p[1]), deltaX: 0, deltaY: -a.wheel, canScroll: true })
    }
    if (a.key) {
      wc.sendInputEvent({ type: 'keyDown', keyCode: a.key })
      if (a.key === 'Enter') wc.sendInputEvent({ type: 'char', keyCode: '\r' })
      wc.sendInputEvent({ type: 'keyUp', keyCode: a.key })
    }
    await sleep(a.wait ?? 300)
  }
}

export interface PanelWatch {
  win?: BrowserWindow
  shapes: string[]
  focusAsked: number
}
/**
 * The terminal's popped panel of this run (its window — the one of the main window's own that takes the keyboard):
 * in this run see-through, the mouse let through, the keyboard never taken from the user — what it asked for is
 * logged instead (its shapes, whether it asked for the keyboard).
 */
export function watchPanel(): PanelWatch {
  const seen: PanelWatch = { shapes: [], focusAsked: 0 }
  app.on('browser-window-created', (_e, w) => {
    if (!w.getParentWindow()) return
    seen.win = w
    w.setIgnoreMouseEvents(true)
    w.setOpacity(0)
    w.setOpacity = () => undefined
    w.focus = () => void seen.focusAsked++
    const setShape = w.setShape.bind(w)
    w.setShape = (r: Electron.Rectangle[]) => (seen.shapes.push(JSON.stringify(r.map((x) => [x.x, x.y, x.width, x.height]))), setShape(r))
  })
  return seen
}
export async function panelStep(seen: PanelWatch, main: BrowserWindow, name: string, l: NonNullable<Step['panel']>, log: string[]): Promise<void> {
  const w = seen.win
  if (!w || w.isDestroyed()) return void log.push(`${name} panel: none`)
  const b = w.getBounds()
  const c = main.getContentBounds()
  log.push(`${name} panel: visible=${w.isVisible()} box=${b.x},${b.y} ${b.width}x${b.height} content=${c.x},${c.y} ${c.width}x${c.height} focusAsked=${seen.focusAsked} shape=${seen.shapes[seen.shapes.length - 1] ?? '-'}`)
  if (w.isVisible()) writeFileSync(join(process.env.QA_SNAP ?? '', `${name}.panel.png`), (await w.webContents.capturePage()).toPNG())
  if (l.input) await drive(w.webContents, () => w.getBounds(), name, l.input, log)
  if (l.js) log.push(`${name} panel js: ${JSON.stringify(await w.webContents.executeJavaScript(l.js, true))}`)
}
