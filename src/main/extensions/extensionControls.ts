import { controlId, controlView, mergeControlSpec, MAX_CONTROLS, oneOnBar, type ControlSpec, type ExtControl } from '../../shared/extensions/controls'
import type { BrowserExtension } from '../../shared/extensions/model'

/** A button as its script put it: whose (an extension; a tab's page — or its background), its spec. */
interface Put {
  extId: string
  id: string
  tabId?: string
  spec: ControlSpec
}
const keyOf = (extId: string, id: string, tabId?: string) => `${extId}\n${tabId ?? ''}\n${id}`

/**
 * The extensions' buttons as their scripts put them (a background's — while it runs; a page's — while that page is
 * the tab's), drawn by the window where the person put them. A click goes back to whoever put the button.
 */
export class ExtensionControls {
  private readonly puts = new Map<string, Put>()
  private timer?: NodeJS.Timeout

  constructor(
    private readonly exts: () => readonly BrowserExtension[],
    private readonly emit: (list: ExtControl[]) => void,
    /** Whether a tab is not shown (a site kept in the background): its page's tab buttons stand on the bar. */
    private readonly tabHidden: (tabId: string) => boolean = () => false,
    /** Which tab's page button stands on the bar when the site is open twice (smaller first: the kept page). */
    private readonly tabRank: (tabId?: string) => number = () => 0,
  ) {}

  /** A button put / changed by a script (`tabId` — a page's); false — not taken (a bad id, too many). */
  set(extId: string, rawId: unknown, raw: unknown, tabId?: string): boolean {
    const id = controlId(rawId)
    if (!id) return false
    const key = keyOf(extId, id, tabId)
    const was = this.puts.get(key)
    if (!was && [...this.puts.values()].filter((p) => p.extId === extId).length >= MAX_CONTROLS) return false
    this.puts.set(key, { extId, id, ...(tabId ? { tabId } : {}), spec: mergeControlSpec(was?.spec ?? {}, raw) })
    this.changed()
    return true
  }
  remove(extId: string, rawId: unknown, tabId?: string): void {
    if (this.puts.delete(keyOf(extId, controlId(rawId), tabId))) this.changed()
  }
  /** A value its button turns, set at once (the wheel: drawn turned before its script answers). */
  setValue(extId: string, id: string, value: number, tabId?: string): void {
    const p = this.puts.get(keyOf(extId, id, tabId))
    if (!p) return
    p.spec = mergeControlSpec(p.spec, { value })
    this.changed()
  }
  /** Who answers a click on this button: the page of its tab, or the background (none — no such button). */
  owner(extId: string, id: string, tabId?: string): 'page' | 'background' | undefined {
    if (tabId && this.puts.has(keyOf(extId, id, tabId))) return 'page'
    return this.puts.has(keyOf(extId, id)) ? 'background' : undefined
  }
  /** A tab's page gone (another one there, the tab closed): its buttons go. */
  dropTab(tabId: string): void {
    this.dropWhere((p) => p.tabId === tabId)
  }
  /** An extension's background started anew or stopped: its buttons go (a new run puts its own). */
  dropBackground(extId: string): void {
    this.dropWhere((p) => p.extId === extId && !p.tabId)
  }
  /** An extension gone or turned off: all its buttons go. */
  dropExtension(extId: string): void {
    this.dropWhere((p) => p.extId === extId)
  }
  list(): ExtControl[] {
    const byId = new Map(this.exts().map((x) => [x.id, x]))
    const out: ExtControl[] = []
    for (const p of this.puts.values()) {
      const x = byId.get(p.extId)
      if (x?.on) out.push(controlView(x, p.id, p.spec, p.tabId, !!p.tabId && this.tabHidden(p.tabId)))
    }
    return oneOnBar(out, this.tabRank)
  }
  /** The window told (once per turn, whatever changed). */
  changed(): void {
    if (this.timer) return
    this.timer = setTimeout(() => {
      this.timer = undefined
      this.emit(this.list())
    }, 0)
  }
  private dropWhere(test: (p: Put) => boolean): void {
    let any = false
    for (const [k, p] of this.puts) if (test(p) && this.puts.delete(k)) any = true
    if (any) this.changed()
  }
}
