import { app, WebContentsView, type BrowserWindow } from 'electron'
import { mkdirSync, readFileSync, writeFileSync } from 'node:fs'
import { join } from 'node:path'

/**
 * Development only (QA_SNAP=<out dir>, QA_SNAP_HOME=<a copy of the user data>): pictures of the windows, never
 * shown on screen — each step runs some script in a window, waits, and saves that window as <name>.png.
 * Steps come from QA_SNAP_STEPS (a JSON file) — [{ name, win?: 'main' | 'island', js?, wait?, w?, h? }].
 */
interface Step {
  name: string
  win?: 'main' | 'island'
  js?: string
  /** Runs in the first visible browser page (a WebContentsView) — after js. */
  vjs?: string
  /** Real (trusted) input into that page, in order: a click at the centre of a CSS selector, typed text, a key. */
  vinput?: Array<{ click?: string; dbl?: string; type?: string; key?: string; mods?: Array<'control' | 'shift' | 'alt'>; at?: string; wait?: number; hold?: number }>
  /**
   * Files picked in the page as a person does: a real click on `click` (it opens the file window — caught by the
   * protocol, never shown), the files given to it; without `click` — straight into the file field `sel`.
   */
  vfiles?: { click?: string; sel?: string; paths: string[] }
  /** The same real input into the window itself (the app's own fields). */
  minput?: Array<{ click?: string; dbl?: string; type?: string; key?: string; mods?: Array<'control' | 'shift' | 'alt'>; at?: string; wait?: number; hold?: number }>
  /** A mouse moved across the window (x, y → x, y in n steps): every cursor change of the window and its pages is logged. */
  move?: [number, number, number, number, number]
  /**
   * Real strokes drawn with the mouse on the window (after js): the points around the centre of `sel`; held still
   * `hold` ms at the end before the button goes up.
   */
  strokes?: Array<{ sel: string; pts: Array<[number, number]>; hold?: number }>
  /** The js's result saved as <name>.json (not logged): a style dump of the window. */
  save?: boolean
  /**
   * For every element of the window matching `selector`: the element held hovered (as under the mouse — its
   * descendants' `:hover` rules apply too), `js` run with its index (`(i) => …`); the results saved as
   * <name>.hover.json. (A style dump of the hover states.)
   */
  hover?: { selector: string; js: string }
  /**
   * The popovers' layer over the pages (main/app/popLayer): its state logged — shown, topmost, its box; `js` run in
   * its page (logged); `at` — an expression in its page giving [x, y]: a real press there; `compare` — its picture
   * against the window's own at its box: the shift that matches best and how far they differ; `input` — real input
   * into the layer, in order (a press at a point of its page, typed text, a key), the layer holding the keyboard.
   */
  /** The terminal's popped panel (its own window): its state logged; real input into it; `js` run in its page. */
  panel?: { js?: string; input?: Array<{ at?: string; type?: string; key?: string; wheel?: number; drag?: [number, number]; wait?: number }> }
  layer?: { js?: string; at?: string; compare?: boolean; input?: Array<{ at?: string; type?: string; key?: string; wheel?: number; drag?: [number, number]; wait?: number }> }
  wait?: number
  w?: number
  h?: number
}
const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms))

/** Each element matching `selector` held in `:hover` (DevTools protocol) while `js(i)` runs in the page; the results by index. */
async function hoverDump(w: BrowserWindow, selector: string, js: string): Promise<unknown[]> {
  const dbg = w.webContents.debugger
  const mine = !dbg.isAttached()
  if (mine) dbg.attach('1.3')
  const out: unknown[] = []
  try {
    await dbg.sendCommand('DOM.enable')
    await dbg.sendCommand('CSS.enable')
    const doc = (await dbg.sendCommand('DOM.getDocument', { depth: -1 })) as { root: { nodeId: number } }
    const { nodeIds } = (await dbg.sendCommand('DOM.querySelectorAll', { nodeId: doc.root.nodeId, selector })) as { nodeIds: number[] }
    for (const [i, nodeId] of nodeIds.entries()) {
      await dbg.sendCommand('CSS.forcePseudoState', { nodeId, forcedPseudoClasses: ['hover'] })
      out.push(await w.webContents.executeJavaScript(`(${js})(${i})`, true))
      await dbg.sendCommand('CSS.forcePseudoState', { nodeId, forcedPseudoClasses: [] })
    }
  } finally {
    if (mine) dbg.detach()
  }
  return out
}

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
      if (s.move) {
        const [x0, y0, x1, y1, n] = s.move
        const seen: string[] = []
        const all = [w.webContents, ...w.contentView.children.filter((x): x is WebContentsView => x instanceof WebContentsView).map((v) => v.webContents)]
        const offs = all.map((wc, k) => {
          const h = (_e: unknown, type: string) => seen.push(`${k === 0 ? 'app' : 'view' + k}:${type}`)
          wc.on('cursor-changed', h)
          return () => wc.off('cursor-changed', h)
        })
        for (let i = 0; i <= n; i++) {
          w.webContents.sendInputEvent({ type: 'mouseMove', x: Math.round(x0 + ((x1 - x0) * i) / n), y: Math.round(y0 + ((y1 - y0) * i) / n) })
          await sleep(25)
        }
        await sleep(200)
        offs.forEach((f) => f())
        log.push(`${s.name} cursors: ${seen.join(' ')}`)
      }
      for (const st of s.strokes ?? []) {
        const c = (await w.webContents.executeJavaScript(`(() => { const e = [...document.querySelectorAll(${JSON.stringify(st.sel)})].pop(); if (!e) return null; const b = e.getBoundingClientRect(); return [b.left + b.width / 2, b.top + b.height / 2] })()`)) as [number, number] | null
        if (!c) {
          log.push(`${s.name}: no ${st.sel}`)
          continue
        }
        const at = (p: [number, number]) => ({ x: Math.round(c[0] + p[0]), y: Math.round(c[1] + p[1]) })
        w.webContents.sendInputEvent({ type: 'mouseMove', ...at(st.pts[0]) })
        w.webContents.sendInputEvent({ type: 'mouseDown', ...at(st.pts[0]), button: 'left', clickCount: 1 })
        for (const p of st.pts.slice(1)) {
          w.webContents.sendInputEvent({ type: 'mouseMove', ...at(p), modifiers: ['leftbuttondown'] })
          await sleep(8)
        }
        await sleep(st.hold ?? 0)
        w.webContents.sendInputEvent({ type: 'mouseUp', ...at(st.pts[st.pts.length - 1]), button: 'left', clickCount: 1 })
        await sleep(300)
      }
      if (s.vfiles) {
        const v = w.contentView.children.find((x): x is WebContentsView => x instanceof WebContentsView && x.getVisible())
        const wc = v?.webContents
        if (wc) {
          const dbg = wc.debugger
          const mine = !dbg.isAttached()
          if (mine) dbg.attach('1.3')
          try {
            if (s.vfiles.click) {
              await dbg.sendCommand('Page.enable')
              await dbg.sendCommand('Page.setInterceptFileChooserDialog', { enabled: true })
              const opened = new Promise<number | undefined>((ok) => {
                const h = (_e: unknown, method: string, p: { backendNodeId?: number }) => {
                  if (method !== 'Page.fileChooserOpened') return
                  dbg.off('message', h)
                  ok(p.backendNodeId)
                }
                dbg.on('message', h)
                setTimeout(() => (dbg.off('message', h), ok(undefined)), 5000)
              })
              const r = (await wc.executeJavaScript(`(() => { const e = document.querySelector(${JSON.stringify(s.vfiles.click)}); if (!e) return null; const b = e.getBoundingClientRect(); return [b.left + b.width / 2, b.top + b.height / 2] })()`)) as [number, number] | null
              if (r) {
                const [x, y] = r.map((n) => Math.round(n * wc.getZoomFactor()))
                wc.sendInputEvent({ type: 'mouseDown', x, y, button: 'left', clickCount: 1 })
                wc.sendInputEvent({ type: 'mouseUp', x, y, button: 'left', clickCount: 1 })
              }
              const node = await opened
              if (node) await dbg.sendCommand('DOM.setFileInputFiles', { files: s.vfiles.paths, backendNodeId: node })
              else log.push(`${s.name}: окно выбора файла не открылось`)
              await dbg.sendCommand('Page.setInterceptFileChooserDialog', { enabled: false })
            } else if (s.vfiles.sel) {
              const doc = (await dbg.sendCommand('DOM.getDocument')) as { root: { nodeId: number } }
              const n = (await dbg.sendCommand('DOM.querySelector', { nodeId: doc.root.nodeId, selector: s.vfiles.sel })) as { nodeId: number }
              await dbg.sendCommand('DOM.setFileInputFiles', { files: s.vfiles.paths, nodeId: n.nodeId })
            }
          } catch (e) {
            log.push(`${s.name}: vfiles ${e instanceof Error ? e.message : String(e)}`)
          } finally {
            if (mine) dbg.detach()
          }
          await sleep(500)
        }
      }
      if (s.vinput || s.minput) {
        const v = w.contentView.children.find((x): x is WebContentsView => x instanceof WebContentsView && x.getVisible())
        const wc = s.minput ? w.webContents : v?.webContents
        for (const a of s.minput ?? s.vinput ?? []) {
          if (!wc) break
          if (a.dbl) {
            const r = (await wc.executeJavaScript(`(() => { const e = document.querySelector(${JSON.stringify(a.dbl)}); if (!e) return null; const b = e.getBoundingClientRect(); return [b.left + b.width / 2, b.top + b.height / 2] })()`)) as [number, number] | null
            if (r) {
              const [x, y] = r.map((v) => Math.round(v * wc.getZoomFactor()))
              wc.sendInputEvent({ type: 'mouseMove', x, y })
              for (const n of [1, 2]) {
                wc.sendInputEvent({ type: 'mouseDown', x, y, button: 'left', clickCount: n })
                wc.sendInputEvent({ type: 'mouseUp', x, y, button: 'left', clickCount: n })
              }
            } else log.push(`${s.name}: no ${a.dbl}`)
          }
          if (a.click) {
            const r = (await wc.executeJavaScript(`(() => { const e = document.querySelector(${JSON.stringify(a.click)}); if (!e) return null; const b = e.getBoundingClientRect(); return [b.left + b.width / 2, b.top + b.height / 2] })()`)) as [number, number] | null
            if (!r) log.push(`${s.name}: no ${a.click}`)
            else {
              const [x, y] = r.map((v) => Math.round(v * wc.getZoomFactor()))
              wc.sendInputEvent({ type: 'mouseMove', x, y })
              wc.sendInputEvent({ type: 'mouseDown', x, y, button: 'left', clickCount: 1 })
              // (a person's click: the button held a moment — the page may redraw before it goes up)
              if (a.hold) await sleep(a.hold)
              wc.sendInputEvent({ type: 'mouseUp', x, y, button: 'left', clickCount: 1 })
            }
          }
          // a click at a point (an expression giving [x, y] in the page)
          if (a.at) {
            const r = (await wc.executeJavaScript(a.at)) as [number, number] | null
            if (!r) log.push(`${s.name}: no point`)
            else {
              const [x, y] = r.map((v) => Math.round(v * wc.getZoomFactor()))
              wc.sendInputEvent({ type: 'mouseMove', x, y })
              wc.sendInputEvent({ type: 'mouseDown', x, y, button: 'left', clickCount: 1 })
              wc.sendInputEvent({ type: 'mouseUp', x, y, button: 'left', clickCount: 1 })
            }
          }
          if (a.type) for (const ch of a.type) wc.sendInputEvent({ type: 'char', keyCode: ch })
          if (a.key) {
            const modifiers = a.mods ?? []
            wc.sendInputEvent({ type: 'keyDown', keyCode: a.key, modifiers })
            if (a.key === 'Enter' && !modifiers.length) wc.sendInputEvent({ type: 'char', keyCode: '\r' })
            wc.sendInputEvent({ type: 'keyUp', keyCode: a.key, modifiers })
          }
          await sleep(a.wait ?? 250)
        }
      }
      if (s.vjs) {
        const v = w.contentView.children.find((x): x is WebContentsView => x instanceof WebContentsView && x.getVisible())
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

/** The popovers' layer of this run: the view of the main window whose page is the layer's. */
const layerOf = (main: BrowserWindow): WebContentsView | undefined =>
  main.contentView.children.find((v): v is WebContentsView => v instanceof WebContentsView && v.webContents.getURL().endsWith('pop.html'))
async function layerStep(main: BrowserWindow, name: string, l: NonNullable<Step['layer']>, log: string[]): Promise<void> {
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
  if (l.input) await drive(v.webContents, () => {
    const c = main.getContentBounds()
    const vb = v.getBounds()
    return { x: c.x + vb.x, y: c.y + vb.y }
  }, name, l.input, log)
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

type Input = NonNullable<NonNullable<Step['layer']>['input']>
/**
 * Real input into a page of its own (the layer's, the terminal panel's), the page holding the keyboard: a press at a
 * point, typed text, a key, the wheel, a drag (`origin` — where the page's corner is on the screen: a real pointer's
 * screen point).
 */
async function drive(wc: Electron.WebContents, origin: () => { x: number; y: number }, name: string, input: Input, log: string[]): Promise<void> {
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

/**
 * The terminal's popped panel of this run (its window — the one of the main window's own that takes the keyboard):
 * in this run see-through, the mouse let through, the keyboard never taken from the user — what it asked for is
 * logged instead (its shapes, whether it asked for the keyboard).
 */
function watchPanel(): { win?: BrowserWindow; shapes: string[]; focusAsked: number } {
  const seen: { win?: BrowserWindow; shapes: string[]; focusAsked: number } = { shapes: [], focusAsked: 0 }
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
async function panelStep(seen: ReturnType<typeof watchPanel>, main: BrowserWindow, name: string, l: NonNullable<Step['panel']>, log: string[]): Promise<void> {
  const w = seen.win
  if (!w || w.isDestroyed()) return void log.push(`${name} panel: none`)
  const b = w.getBounds()
  const c = main.getContentBounds()
  log.push(`${name} panel: visible=${w.isVisible()} box=${b.x},${b.y} ${b.width}x${b.height} content=${c.x},${c.y} ${c.width}x${c.height} focusAsked=${seen.focusAsked} shape=${seen.shapes[seen.shapes.length - 1] ?? '-'}`)
  if (w.isVisible()) writeFileSync(join(process.env.QA_SNAP ?? '', `${name}.panel.png`), (await w.webContents.capturePage()).toPNG())
  if (l.input) await drive(w.webContents, () => w.getBounds(), name, l.input, log)
  if (l.js) log.push(`${name} panel js: ${JSON.stringify(await w.webContents.executeJavaScript(l.js, true))}`)
}
