/** When a run was, in short: today — the time, else the day too. */
export function whenLabel(at: number): string {
  const d = new Date(at)
  const time = d.toLocaleTimeString('ru', { hour: '2-digit', minute: '2-digit', second: '2-digit' })
  return d.toDateString() === new Date().toDateString() ? time : `${d.toLocaleDateString('ru', { day: '2-digit', month: '2-digit' })} ${time}`
}
