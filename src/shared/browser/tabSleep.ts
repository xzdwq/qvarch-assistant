/**
 * When a tab not shown may fall asleep (its page closed, made again when shown): after the set minutes of rest —
 * counted from when it was last shown or last played sound; a tab playing media never does (a pause between tracks,
 * a buffering — no sound at that moment, the music still on).
 */
export interface TabRest {
  /** When it was last on the screen. */
  seen: number
  /** When it last played sound or its media stopped. */
  heardAt?: number
  /** Its page plays media now. */
  playing?: boolean
}

/** Whether the tab may fall asleep now (`min` — the settings' minutes; 0 — tabs never sleep). */
export function mayFallAsleep(t: TabRest, now: number, min: number): boolean {
  if (!min || t.playing) return false
  return now - Math.max(t.seen, t.heardAt ?? 0) > min * 60_000
}
