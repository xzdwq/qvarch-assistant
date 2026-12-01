/** A tab's page at a glance (the status line while the Браузер is open): its memory and its network. */
export interface TabStats {
  /** Its process's memory, KB (none — not known). */
  memoryKb?: number
  /** Requests since the page opened. */
  requests: number
  /** The last XHR / fetch, the last WebSocket opened (ms; none — not yet). */
  lastHttp?: number
  lastWs?: number
}

/** How long ago, short: «сейчас», «12 с», «5 мин», «2 ч». */
export function agoShort(at: number | undefined, now: number): string {
  if (!at) return '—'
  const s = Math.max(0, Math.round((now - at) / 1000))
  if (s < 2) return 'сейчас'
  if (s < 60) return `${s} с`
  const m = Math.floor(s / 60)
  if (m < 60) return `${m} мин`
  return `${Math.floor(m / 60)} ч`
}

/** Memory, short: «84 МБ», «1,2 ГБ». */
export function memoryShort(kb: number | undefined): string {
  if (!kb) return '—'
  const mb = kb / 1024
  return mb < 1024 ? `${Math.round(mb)} МБ` : `${(mb / 1024).toFixed(1).replace('.', ',')} ГБ`
}
