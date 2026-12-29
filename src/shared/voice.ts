/** The title a dictated block has until its transcript arrives. */
export const VOICE_PENDING = 'Голосовое описание…'

/** Transcript → block title (first sentence / line, ≤ 80 chars) + the full text as description. */
export function titleFromTranscript(t: string): { label: string; description?: string } {
  const text = t.trim()
  const first = (text.split(/\n|(?<=[.!?])\s/)[0] ?? text).trim()
  const label = first.length > 80 ? `${first.slice(0, 77).trimEnd()}…` : first
  return { label: label || 'Голосовое описание', description: text.length > label.length ? text : undefined }
}
