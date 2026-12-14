/**
 * The network of a note's browser held back, as DevTools does it (Network.emulateNetworkConditions): a preset or
 * one's own numbers, kept in the block's body as `network: …`. It holds for the block's tabs and for the Playwright
 * scenarios run in it (`in=<name>`) — a slow site's problems reproduced and tested.
 */

/** A network as written: the delay of each request, the speeds (kbit/s; 0 — not limited), offline. */
export interface NetworkProfile {
  latency: number
  downKbps: number
  upKbps: number
  offline: boolean
}

/** The presets (DevTools' own numbers): the id written in the note, the name in the menu. */
export const NETWORK_PRESETS = [
  { id: 'fast4g', title: 'Быстрый 4G', short: '4G', profile: { latency: 165, downKbps: 8100, upKbps: 1350, offline: false } },
  { id: 'slow4g', title: 'Медленный 4G', short: 'медл. 4G', profile: { latency: 563, downKbps: 1440, upKbps: 675, offline: false } },
  { id: 'slow3g', title: 'Медленный 3G', short: '3G', profile: { latency: 2000, downKbps: 400, upKbps: 400, offline: false } },
  { id: 'offline', title: 'Офлайн', short: 'офлайн', profile: { latency: 0, downKbps: 0, upKbps: 0, offline: true } },
] as const satisfies ReadonlyArray<{ id: string; title: string; short: string; profile: NetworkProfile }>
export type NetworkPresetId = (typeof NETWORK_PRESETS)[number]['id']

const presetOf = (id: string) => NETWORK_PRESETS.find((p) => p.id === id.toLowerCase())
const same = (a: NetworkProfile, b: NetworkProfile) => a.latency === b.latency && a.downKbps === b.downKbps && a.upKbps === b.upKbps && a.offline === b.offline
/** The preset a profile is (none — one's own numbers). */
export const presetFor = (p: NetworkProfile) => NETWORK_PRESETS.find((x) => same(x.profile, p))

/** Own numbers: `300ms 1000kbps 500kbps` — the delay, download, upload (no upload — as download). */
const CUSTOM = /^(\d+)\s*ms\s+(\d+)\s*kbps(?:\s+(\d+)\s*kbps)?$/i

/** The text after `network:` — a preset id or own numbers; `off`, empty or nonsense — not limited. */
export function parseNetwork(text: string | undefined): NetworkProfile | undefined {
  const t = (text ?? '').trim()
  if (!t || t.toLowerCase() === 'off') return undefined
  const preset = presetOf(t)
  if (preset) return { ...preset.profile }
  const m = CUSTOM.exec(t)
  if (!m) return undefined
  const down = Number(m[2])
  return { latency: Number(m[1]), downKbps: down, upKbps: m[3] === undefined ? down : Number(m[3]), offline: false }
}

/** How a profile is written in the note: a preset's id, else own numbers. */
export function formatNetwork(p: NetworkProfile): string {
  return presetFor(p)?.id ?? `${p.latency}ms ${p.downKbps}kbps ${p.upKbps}kbps`
}

/** A profile in words (the button's title, the menu). */
export function networkLabel(p: NetworkProfile | undefined): string {
  if (!p) return 'Без ограничений'
  return presetFor(p)?.title ?? `${p.latency} мс · ↓${p.downKbps} · ↑${p.upKbps} кбит/с`
}

/** The protocol's parameters (bytes/s; -1 — no limit); none — the limits taken off. */
export function networkConditions(p: NetworkProfile | undefined): { offline: boolean; latency: number; downloadThroughput: number; uploadThroughput: number } {
  if (!p) return { offline: false, latency: 0, downloadThroughput: -1, uploadThroughput: -1 }
  const bps = (kbps: number) => (kbps > 0 ? Math.round((kbps * 1000) / 8) : -1)
  return { offline: p.offline, latency: p.latency, downloadThroughput: bps(p.downKbps), uploadThroughput: bps(p.upKbps) }
}

/** How the AI is told of it (the browser component's guide) — from the presets. */
export const networkGuide = (): string =>
  `Ограничение сети, как в DevTools: строка в теле network: <профиль> — ${NETWORK_PRESETS.map((p) => `${p.id} (${p.title})`).join(', ')}; или свои числа network: 300ms 1000kbps 500kbps (задержка, скорость загрузки и отдачи); нет строки или off — без ограничений. Действует на вкладки блока и на сценарии Playwright в нём (in=<name>): так воспроизводят и тестируют поведение сайта на медленной сети и без сети (лоадеры, тайм-ауты, повторы).`
