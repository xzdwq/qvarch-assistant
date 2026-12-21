import { sizeText } from '../../sizeText'
import { animCost } from '../inspect/animStats'
import { perfDevice, perfNetworkTitle, type PerfPage, type PerfResource, type PerfRun } from './perfModel'

/** Web Vitals' bounds (web.dev): up to `good` — good, past `poor` — poor, between — needs work. */
export const VITALS = {
  lcp: { good: 2500, poor: 4000 },
  fcp: { good: 1800, poor: 3000 },
  cls: { good: 0.1, poor: 0.25 },
  ttfb: { good: 800, poor: 1800 },
} as const
type Vital = keyof typeof VITALS
const mark = (k: Vital, v: number) => (v <= VITALS[k].good ? 'хорошо' : v > VITALS[k].poor ? 'плохо' : 'средне')
const ms = (v?: number) => (v === undefined ? '—' : v >= 1000 ? `${(v / 1000).toFixed(2)} с` : `${v} мс`)

/** The heaviest files listed. */
export const PERF_TOP = 12
/** The animations listed. */
const ANIM_TOP = 10

/** One address's requests summed (a video loaded in parts — one line). */
export interface PerfFile {
  url: string
  type: string
  requests: number
  bytes: number
  ms: number
  failed?: string
  /** Its requests the page stopped itself (not failures). */
  canceled: number
  /** Still coming when the measuring ended. */
  unfinished: boolean
  cache?: string
}
/** The files a browser should keep between visits (the page itself and API answers — not expected to). */
export const STATIC_TYPES = ['Script', 'Stylesheet', 'Image', 'Media', 'Font'] as const
const isStatic = (type: string) => (STATIC_TYPES as readonly string[]).includes(type)
export function filesOf(resources: readonly PerfResource[]): PerfFile[] {
  const by = new Map<string, PerfFile>()
  for (const r of resources) {
    const f = by.get(r.url) ?? { url: r.url, type: r.type, requests: 0, bytes: 0, ms: 0, canceled: 0, unfinished: false }
    f.requests++
    f.bytes += r.bytes
    f.ms = Math.max(f.ms, r.ms)
    if (r.failed) f.failed = r.failed
    if (r.canceled) f.canceled++
    f.unfinished ||= !!r.unfinished
    f.cache ??= r.cache
    by.set(r.url, f)
  }
  return [...by.values()].sort((a, b) => b.bytes - a.bytes)
}
/** Bytes and files by type, the heaviest first. */
export function byType(files: readonly PerfFile[]): Array<{ type: string; files: number; bytes: number }> {
  const by = new Map<string, { type: string; files: number; bytes: number }>()
  for (const f of files) {
    const t = by.get(f.type) ?? { type: f.type, files: 0, bytes: 0 }
    t.files++
    t.bytes += f.bytes
    by.set(f.type, t)
  }
  return [...by.values()].sort((a, b) => b.bytes - a.bytes)
}

const short = (url: string) => (url.length > 110 ? `${url.slice(0, 60)}…${url.slice(-45)}` : url)

function vitalsLines(p: PerfPage): string[] {
  const v = (k: Vital, value: number | undefined, text: string) => (value === undefined ? `- ${k.toUpperCase()}: —` : `- ${k.toUpperCase()}: ${text} (${mark(k, value)})`)
  return [
    v('ttfb', p.ttfb, ms(p.ttfb)),
    v('fcp', p.fcp, ms(p.fcp)),
    v('lcp', p.lcp?.t, `${ms(p.lcp?.t)} — ${p.lcp?.el || '?'}${p.lcp?.url ? ` (${short(p.lcp.url)})` : ''}`),
    v('cls', p.cls, String(p.cls)),
    `- DOMContentLoaded ${ms(p.dcl)} · load ${ms(p.load)}`,
    `- Долгие задачи: ${p.longTasks.count} · ${ms(p.longTasks.ms)} · элементов DOM: ${p.domNodes}`,
  ]
}
function videoLines(p: PerfPage): string[] {
  return p.videos.map((v) => {
    const notes = [!v.poster && 'без poster', v.w && v.box[0] > v.w * 1.2 && `кадр ${v.w}×${v.h} растянут на ${v.box[0]}×${v.box[1]}`, v.autoplay && 'autoplay', v.loop && 'loop', v.muted && 'без звука'].filter(Boolean)
    return `- ${short(v.src) || '(без src)'} · ${v.w}×${v.h}, ${v.duration} с, загружено до ${v.buffered} с · preload=${v.preload || '—'}${notes.length ? ` · ${notes.join(', ')}` : ''}`
  })
}
function animationLines(p: PerfPage): string[] {
  if (!p.animations.length) return ['- не идут']
  const costs = p.animations.map((a) => animCost(a.props))
  const count = (c: string) => costs.filter((x) => x === c).length
  return [
    `- идут: ${p.animations.length} (бесконечных ${p.animations.filter((a) => a.infinite).length}) · пересчёт раскладки: ${count('layout')}, перерисовка: ${count('paint')}, только композитор: ${count('composite')}`,
    ...p.animations.slice(0, ANIM_TOP).map((a, i) => `  · ${a.target || '?'} — ${a.kind} «${a.name}» ${a.props.join(', ') || '—'} · ${ms(a.duration)}${a.infinite ? ' · бесконечно' : ''} · ${costs[i]}`),
  ]
}

/** Static files the server says nothing of keeping (each visit asks for them again), the heaviest first. */
export const uncached = (files: readonly PerfFile[]): PerfFile[] => files.filter((f) => isStatic(f.type) && !f.failed && f.bytes > 0 && !f.cache)

function cacheLines(files: readonly PerfFile[]): string[] {
  const none = uncached(files)
  if (!none.length) return []
  return ['', `Без Cache-Control (каждый визит — заново): ${none.length} · ${sizeText(none.reduce((a, f) => a + f.bytes, 0))}`, ...none.slice(0, PERF_TOP).map((f) => `- ${sizeText(f.bytes)} · ${f.type} · ${short(f.url)}`)]
}
function imageLines(p: PerfPage, files: readonly PerfFile[], scrolled: boolean): string[] {
  const i = p.images
  const sizeOf = (src: string) => files.find((f) => f.url === src)?.bytes
  // (after scrolling to the end a placeholder still shown — the page's lazy loading never swapped it: a finding itself)
  const held = scrolled ? `остались заглушками и после прокрутки до конца: ${i.held}` : `отложены до прокрутки (заглушка): ${i.held}`
  return [
    `Картинки: ${i.total} · ${held} · без width/height: ${i.noSize} · ниже первого экрана без lazy: ${i.eagerBelow}`,
    ...(i.oversized.length
      ? [
          `Крупнее своего блока (с учётом плотности экрана ×${i.dpr}):`,
          ...i.oversized.map((o) => {
            const b = sizeOf(o.src)
            return `- ${o.nw}×${o.nh} в блоке ${o.cw}×${o.ch}${b !== undefined ? ` · ${sizeText(b)}` : ''}${o.srcset ? '' : ' · без srcset'} · ${short(o.src)}`
          }),
        ]
      : []),
  ]
}

/** The measuring as the AI reads it: how, the totals, Web Vitals, the heaviest files, videos, animations, pictures. */
export function perfReportText(run: PerfRun): string {
  const files = filesOf(run.resources)
  const total = files.reduce((a, f) => a + f.bytes, 0)
  const failed = files.filter((f) => f.failed)
  const going = files.filter((f) => f.unfinished)
  const canceled = files.filter((f) => f.canceled && !f.bytes)
  const head = `Замер ${run.url} · ${perfDevice(run.device).title} · сеть: ${perfNetworkTitle(run.network)} · кэш выключен (первый визит) · наблюдение после загрузки ${ms(run.settleMs)}${run.scroll ? ', с прокруткой до конца' : ' без прокрутки (отложенное до прокрутки не загружено)'}`
  if (run.error && !run.resources.length) return `${head}\nНе удалось: ${run.error}`
  const lines = [
    head,
    ...(run.error ? [`Предупреждение: ${run.error}`] : []),
    '',
    `Загружено: ${sizeText(total)} · файлов ${files.length} · запросов ${run.resources.length}`,
    ...byType(files).map((t) => `- ${t.type}: ${sizeText(t.bytes)} · ${t.files}`),
    '',
    `Самые тяжёлые:`,
    ...files.slice(0, PERF_TOP).map((f) => `- ${sizeText(f.bytes)} · ${f.type} · ${ms(f.ms)}${f.requests > 1 ? ` · частями: ${f.requests} запросов` : ''} · ${short(f.url)}`),
    ...(failed.length ? ['', 'Ошибки загрузки:', ...failed.slice(0, PERF_TOP).map((f) => `- ${short(f.url)} — ${f.failed}`)] : []),
    ...(going.length ? ['', `Ещё грузились к концу замера (размер — сколько пришло): ${going.map((f) => `${short(f.url)} · ${sizeText(f.bytes)}`).join('; ')}`] : []),
    ...(canceled.length ? ['', `Отменены самой страницей, не загружены (не ошибка — обычно ленивая подгрузка сменила источник): ${canceled.length}`, ...canceled.slice(0, PERF_TOP).map((f) => `- ${short(f.url)}`)] : []),
    ...cacheLines(files),
  ]
  const p = run.page
  if (!p) return [...lines, '', 'Данные страницы не получены (она не ответила).'].join('\n')
  return [
    ...lines,
    '',
    'Web Vitals (с начала загрузки):',
    ...vitalsLines(p),
    ...(p.videos.length ? ['', 'Видео:', ...videoLines(p)] : []),
    '',
    'Анимации:',
    ...animationLines(p),
    '',
    ...imageLines(p, files, !!run.scroll),
  ].join('\n')
}
