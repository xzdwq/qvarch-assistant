import { WebContentsView, type BrowserWindow } from 'electron'
import { centreOf, firstOf, sleep, type PageInput, type Step } from './step'

/** The window's first visible browser page (a WebContentsView). */
export const visiblePage = (w: BrowserWindow): WebContentsView | undefined => w.contentView.children.find((x): x is WebContentsView => x instanceof WebContentsView && x.getVisible())

/** Each element matching `selector` held in `:hover` (DevTools protocol) while `js(i)` runs in the page; the results by index. */
export async function hoverDump(w: BrowserWindow, selector: string, js: string): Promise<unknown[]> {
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

/** A mouse moved across the window in steps: every cursor change of the window and its pages, logged. */
export async function moveStep(w: BrowserWindow, name: string, move: NonNullable<Step['move']>, log: string[]): Promise<void> {
  const [x0, y0, x1, y1, n] = move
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
  log.push(`${name} cursors: ${seen.join(' ')}`)
}

/** Real strokes drawn with the mouse around the centre of an element (the last matching one). */
export async function strokesStep(w: BrowserWindow, name: string, strokes: NonNullable<Step['strokes']>, log: string[]): Promise<void> {
  for (const st of strokes) {
    const c = await centreOf(w.webContents, `[...document.querySelectorAll(${JSON.stringify(st.sel)})].pop()`)
    if (!c) {
      log.push(`${name}: no ${st.sel}`)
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
}

/** Files picked in the visible page: through its file window (caught by the protocol, never shown), or straight into a field. */
export async function filesStep(w: BrowserWindow, name: string, files: NonNullable<Step['vfiles']>, log: string[]): Promise<void> {
  const wc = visiblePage(w)?.webContents
  if (!wc) return
  const dbg = wc.debugger
  const mine = !dbg.isAttached()
  if (mine) dbg.attach('1.3')
  try {
    if (files.click) {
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
      const r = await centreOf(wc, firstOf(files.click))
      if (r) {
        const [x, y] = r.map((n) => Math.round(n * wc.getZoomFactor()))
        wc.sendInputEvent({ type: 'mouseDown', x, y, button: 'left', clickCount: 1 })
        wc.sendInputEvent({ type: 'mouseUp', x, y, button: 'left', clickCount: 1 })
      }
      const node = await opened
      if (node) await dbg.sendCommand('DOM.setFileInputFiles', { files: files.paths, backendNodeId: node })
      else log.push(`${name}: окно выбора файла не открылось`)
      await dbg.sendCommand('Page.setInterceptFileChooserDialog', { enabled: false })
    } else if (files.sel) {
      const doc = (await dbg.sendCommand('DOM.getDocument')) as { root: { nodeId: number } }
      const n = (await dbg.sendCommand('DOM.querySelector', { nodeId: doc.root.nodeId, selector: files.sel })) as { nodeId: number }
      await dbg.sendCommand('DOM.setFileInputFiles', { files: files.paths, nodeId: n.nodeId })
    }
  } catch (e) {
    log.push(`${name}: vfiles ${e instanceof Error ? e.message : String(e)}`)
  } finally {
    if (mine) dbg.detach()
  }
  await sleep(500)
}

/** A press (and release) at a page point, `count` — the click's number in a double click. */
const press = (wc: Electron.WebContents, x: number, y: number, count = 1) => {
  wc.sendInputEvent({ type: 'mouseDown', x, y, button: 'left', clickCount: count })
  wc.sendInputEvent({ type: 'mouseUp', x, y, button: 'left', clickCount: count })
}
/** A CSS-px point of the page in the input's px (the page's zoom). */
const zoomed = (wc: Electron.WebContents, p: [number, number]) => p.map((v) => Math.round(v * wc.getZoomFactor())) as [number, number]

/** Real input, in order, into the window itself (`minput`) or its visible page (`vinput`). */
export async function inputStep(w: BrowserWindow, name: string, s: Pick<Step, 'vinput' | 'minput'>, log: string[]): Promise<void> {
  const wc = s.minput ? w.webContents : visiblePage(w)?.webContents
  const list: PageInput[] = s.minput ?? s.vinput ?? []
  for (const a of list) {
    if (!wc) break
    if (a.dbl) {
      const r = await centreOf(wc, firstOf(a.dbl))
      if (r) {
        const [x, y] = zoomed(wc, r)
        wc.sendInputEvent({ type: 'mouseMove', x, y })
        for (const n of [1, 2]) press(wc, x, y, n)
      } else log.push(`${name}: no ${a.dbl}`)
    }
    if (a.click) {
      const r = await centreOf(wc, firstOf(a.click))
      if (!r) log.push(`${name}: no ${a.click}`)
      else {
        const [x, y] = zoomed(wc, r)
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
      if (!r) log.push(`${name}: no point`)
      else {
        const [x, y] = zoomed(wc, r)
        wc.sendInputEvent({ type: 'mouseMove', x, y })
        press(wc, x, y)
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
