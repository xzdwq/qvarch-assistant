/** A mouse wheel's notches scrolled as one smooth way (the reading mode); a touchpad is smooth by itself. */

export interface WheelLike {
  deltaMode: number
  deltaX: number
  deltaY: number
  /** The wheel's own count: ±120 a notch (a touchpad — any number). */
  wheelDeltaY?: number
}
const NOTCH = 120
/** A turn of a mouse wheel by whole notches, not a touchpad's or a fine wheel's own small steps. */
export function isNotchWheel(e: WheelLike): boolean {
  if (e.deltaX || !e.deltaY) return false
  if (e.deltaMode !== 0) return true
  return !!e.wheelDeltaY && e.wheelDeltaY % NOTCH === 0 && Math.abs(e.deltaY) >= 40
}

/** How fast the way left melts: after this many ms a third of it is left. */
const MELT_MS = 65
/** The way still to go: added to by each notch, gone by steps (the longer it is, the bigger the step). */
export class WheelGlide {
  left = 0
  /** One more notch; the other way — the old way is dropped. */
  add(px: number): void {
    this.left = this.left * px < 0 ? px : this.left + px
  }
  /** The step of a frame `ms` long. */
  step(ms: number): number {
    const go = Math.abs(this.left) < 1 ? this.left : this.left * (1 - Math.exp(-ms / MELT_MS))
    this.left -= go
    return go
  }
  stop(): void {
    this.left = 0
  }
}
