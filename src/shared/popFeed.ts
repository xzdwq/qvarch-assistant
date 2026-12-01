import type { PopFrame, PopStyles } from './popLayer'

/**
 * What goes to the layer's page (shared/popLayer), in order — main's side, no Electron in it. The window gives its
 * styles ahead of any popover (the layer made ready) and again in a frame when they change; frames may come one after
 * another while the page loads (only the last one is kept) and the page may load again — so the styles are kept apart
 * from the frames and given to the page first, every time it is loaded.
 */
export class PopFeed {
  private frame?: PopFrame
  private css?: PopStyles
  private loaded = false
  /** The page, as loaded now, has the styles. */
  private styled = false

  /** The window's styles ahead of any frame: what to send the page now (none — it is not loaded yet: given on load). */
  prepare(css: PopStyles): PopStyles | undefined {
    this.css = css
    if (!this.loaded) return undefined
    this.styled = true
    return css
  }
  /** A frame from the window: what to send now (none — the page is not loaded yet: it gets the last frame then). */
  next(frame: PopFrame): PopFrame | undefined {
    if (frame.css) this.css = frame.css
    this.frame = frame
    return this.loaded ? this.withStyles(frame) : undefined
  }
  /** The page loaded (or loaded again): the styles to give it first, then the last frame (if one is to be shown). */
  pageLoaded(): { css?: PopStyles; frame?: PopFrame } {
    this.loaded = true
    this.styled = !!this.css
    return { css: this.css, frame: this.frame }
  }
  /** A new page (not loaded yet). */
  reset(): void {
    this.loaded = false
    this.styled = false
  }
  /** Nothing to show (the frame forgotten; the styles kept for the next one). */
  clear(): void {
    this.frame = undefined
  }
  /** The frame shown now. */
  current(): PopFrame | undefined {
    return this.frame
  }
  private withStyles(frame: PopFrame): PopFrame {
    const css = frame.css ?? (this.styled ? undefined : this.css)
    if (!css) return frame
    this.styled = true
    return { ...frame, css }
  }
}
