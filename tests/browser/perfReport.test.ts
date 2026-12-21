import { describe, expect, it } from 'vitest'
import { mobileUa, perfDevice, perfNetwork, type PerfPage, type PerfRun } from '../../src/shared/browser/perf/perfModel'
import { byType, filesOf, perfReportText } from '../../src/shared/browser/perf/perfReport'

const page: PerfPage = {
  ttfb: 120,
  fcp: 900,
  dcl: 1500,
  load: 3200,
  lcp: { t: 4500, el: 'video.banner__background', url: 'http://site/v.mp4' },
  cls: 0.02,
  longTasks: { count: 2, ms: 180 },
  domNodes: 900,
  videos: [{ src: 'http://site/v.mp4', poster: '', preload: 'metadata', autoplay: true, loop: false, muted: true, w: 852, h: 480, box: [1456, 948], duration: 60, buffered: 12 }],
  animations: [
    { kind: 'css', name: 'spin', target: 'div.loader', props: ['transform'], duration: 1000, infinite: true },
    { kind: 'transition', name: 'width', target: 'div.bar', props: ['width'], duration: 300, infinite: false },
  ],
  images: { total: 10, noSize: 3, eagerBelow: 4, held: 5, dpr: 1, oversized: [{ src: 'http://site/big.png', nw: 2400, nh: 1600, cw: 312, ch: 208, srcset: false }] },
}
const run = (over: Partial<PerfRun> = {}): PerfRun => ({
  url: 'http://site/',
  device: 'mobile',
  network: 'slow4g',
  settleMs: 5000,
  resources: [
    { url: 'http://site/', type: 'Document', bytes: 30_000, ms: 600 },
    { url: 'http://site/v.mp4', type: 'Media', bytes: 1_000_000, ms: 3000 },
    { url: 'http://site/v.mp4', type: 'Media', bytes: 500_000, ms: 2000, unfinished: true },
    { url: 'http://site/lazy.webp', type: 'Image', bytes: 0, ms: 10, canceled: true },
    { url: 'http://site/x.css', type: 'Stylesheet', bytes: 0, ms: 5, failed: 'net::ERR_FAILED' },
    { url: 'http://site/a.js', type: 'Script', bytes: 200_000, ms: 400, cache: 'max-age=3600' },
    { url: 'http://site/big.png', type: 'Image', bytes: 1_700_000, ms: 900 },
  ],
  page,
  ...over,
})

describe('page_perf: the report', () => {
  it('a video loaded in parts — one file, its bytes summed, the heaviest first', () => {
    const files = filesOf(run().resources)
    expect(files.find((f) => f.url === 'http://site/v.mp4')).toMatchObject({ requests: 2, bytes: 1_500_000, ms: 3000 })
    expect(files.map((f) => f.bytes)).toEqual([...files.map((f) => f.bytes)].sort((a, b) => b - a))
    expect(byType(files).map((t) => t.type)).toEqual(['Image', 'Media', 'Script', 'Document', 'Stylesheet'])
  })
  it('says how it was measured, Web Vitals marked by their bounds, the video and animation facts', () => {
    const t = perfReportText(run())
    expect(t).toContain('Телефон')
    expect(t).toContain('Медленный 4G')
    expect(t).toContain('кэш выключен')
    expect(t).toContain('частями: 2 запросов')
    expect(t).toMatch(/LCP: 4\.50 с — video\.banner__background .*\(плохо\)/)
    expect(t).toMatch(/CLS: 0\.02 \(хорошо\)/)
    expect(t).toContain('без poster')
    expect(t).toContain('кадр 852×480 растянут на 1456×948')
    expect(t).toContain('бесконечных 1')
    expect(t).toContain('пересчёт раскладки: 1')
    expect(t).toContain('без width/height: 3')
    expect(t).toContain('отложены до прокрутки (заглушка): 5')
    expect(t).toContain('без прокрутки')
  })
  it('a picture far larger than its box — with its weight; static files without Cache-Control — listed (the page itself is not)', () => {
    const t = perfReportText(run({ scroll: true }))
    expect(t).toMatch(/2400×1600 в блоке 312×208 · 1[,.]6\d* МБ · без srcset/)
    expect(t).toContain('с прокруткой до конца')
    expect(t).toContain('остались заглушками и после прокрутки до конца: 5')
    const cache = t.slice(t.indexOf('Без Cache-Control'))
    expect(cache).toContain('big.png')
    expect(cache).not.toContain('a.js')
    expect(cache.split('\n').some((l) => l.endsWith(' http://site/'))).toBe(false)
  })
  it('failures, requests the page stopped itself, ones still coming — each said apart', () => {
    const t = perfReportText(run())
    const errors = t.slice(t.indexOf('Ошибки загрузки:'), t.indexOf('Ещё грузились'))
    expect(errors).toContain('x.css — net::ERR_FAILED')
    expect(errors).not.toContain('lazy.webp')
    expect(errors).not.toContain('v.mp4')
    expect(t).toMatch(/Ещё грузились к концу замера .*v\.mp4 · 1[,.]4\d* МБ/)
    expect(t).toContain('Отменены самой страницей, не загружены (не ошибка — обычно ленивая подгрузка сменила источник): 1')
    expect(t.slice(t.indexOf('Без Cache-Control'))).not.toContain('lazy.webp')
  })
  it('a page that never loaded — the error alone; loaded but silent — said so', () => {
    expect(perfReportText(run({ resources: [], page: undefined, error: 'тайм-аут' }))).toMatch(/Не удалось: тайм-аут$/)
    expect(perfReportText(run({ page: undefined }))).toContain('Данные страницы не получены')
  })
  it('unknown device or network — the defaults; a phone UA made of the browser’s own', () => {
    expect(perfDevice('tablet').id).toBe('desktop')
    expect(perfNetwork('offline')).toBe('none')
    const ua = mobileUa('Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/130.0 Safari/537.36')
    expect(ua).toBe('Mozilla/5.0 (Linux; Android 14; Pixel 8) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/130.0 Mobile Safari/537.36')
  })
})
