/**
 * The page's own account of its load, run in it after the wait (executeJavaScript; its value — a PerfPage): the
 * navigation's timings, Web Vitals from the buffered entries (LCP, CLS, long tasks), the videos, the animations running,
 * the pictures that make the layout jump, load too early, are held for later or come far larger than drawn. Plain JavaScript (it runs in the page, not here).
 */
/** Whether the page is scrolled to its end (the wheel's scrolling stops there). */
export const PERF_AT_END_SCRIPT = 'scrollY + innerHeight >= document.documentElement.scrollHeight - 2'

export const PERF_PAGE_SCRIPT = `(async () => {
  const r = (n) => (typeof n === 'number' && isFinite(n) ? Math.round(n) : undefined)
  const sel = (el) => {
    if (!el || !el.tagName) return ''
    const id = el.id ? '#' + el.id : ''
    const cls = typeof el.className === 'string' && el.className.trim() ? '.' + el.className.trim().split(/\\s+/).slice(0, 2).join('.') : ''
    return (el.tagName.toLowerCase() + id + cls).slice(0, 80)
  }
  const entries = (type) => new Promise((ok) => {
    const got = []
    try {
      const o = new PerformanceObserver((l) => got.push(...l.getEntries()))
      o.observe({ type, buffered: true })
      setTimeout(() => (o.disconnect(), ok(got)), 150)
    } catch (e) { ok(got) }
  })
  const nav = performance.getEntriesByType('navigation')[0]
  const fcp = performance.getEntriesByName('first-contentful-paint')[0]
  const [lcps, shifts, longs] = await Promise.all([entries('largest-contentful-paint'), entries('layout-shift'), entries('longtask')])
  const lcp = lcps[lcps.length - 1]
  const cls = shifts.filter((s) => !s.hadRecentInput).reduce((a, s) => a + s.value, 0)
  const videos = [...document.querySelectorAll('video')].map((v) => ({
    src: (v.currentSrc || v.src || '').slice(0, 300), poster: v.poster || '', preload: v.preload || '', autoplay: v.autoplay, loop: v.loop, muted: v.muted,
    w: v.videoWidth, h: v.videoHeight, box: [v.clientWidth, v.clientHeight], duration: r(v.duration) ?? 0,
    buffered: v.buffered.length ? Math.round(v.buffered.end(v.buffered.length - 1)) : 0,
  }))
  const animations = (document.getAnimations ? document.getAnimations() : []).filter((a) => a.playState === 'running').slice(0, 60).map((a) => {
    const t = a.effect && a.effect.getTiming ? a.effect.getTiming() : {}
    const frames = a.effect && a.effect.getKeyframes ? a.effect.getKeyframes() : []
    const props = [...new Set(frames.flatMap((f) => Object.keys(f).filter((k) => !['offset', 'computedOffset', 'easing', 'composite'].includes(k))))]
    const kind = a.animationName !== undefined ? 'css' : a.transitionProperty !== undefined ? 'transition' : 'js'
    return { kind, name: String(a.animationName || a.transitionProperty || a.id || ''), target: sel(a.effect && a.effect.target), props, duration: r(Number(t.duration)) ?? 0, infinite: t.iterations === Infinity }
  })
  const imgs = [...document.images]
  const fold = innerHeight
  // (a placeholder shown — data: or an empty svg — the picture is loaded later by the page's own script)
  const held = (i) => !i.currentSrc || i.currentSrc.startsWith('data:')
  const real = imgs.filter((i) => !held(i) && i.naturalWidth > 0)
  const oversized = real
    .filter((i) => i.clientWidth > 0 && i.naturalWidth > i.clientWidth * devicePixelRatio * 1.5)
    .sort((a, b) => b.naturalWidth * b.naturalHeight - a.naturalWidth * a.naturalHeight)
    .slice(0, 12)
    .map((i) => ({ src: i.currentSrc.slice(0, 300), nw: i.naturalWidth, nh: i.naturalHeight, cw: Math.round(i.clientWidth), ch: Math.round(i.clientHeight), srcset: !!i.getAttribute('srcset') }))
  return {
    ttfb: nav ? r(nav.responseStart) : undefined, fcp: fcp ? r(fcp.startTime) : undefined,
    dcl: nav ? r(nav.domContentLoadedEventEnd) : undefined, load: nav ? r(nav.loadEventEnd) : undefined,
    lcp: lcp ? { t: r(lcp.startTime), el: sel(lcp.element), url: lcp.url || undefined } : undefined,
    cls: Math.round(cls * 1000) / 1000,
    longTasks: { count: longs.length, ms: r(longs.reduce((a, l) => a + l.duration, 0)) ?? 0 },
    domNodes: document.getElementsByTagName('*').length,
    videos, animations,
    images: {
      total: imgs.length,
      noSize: imgs.filter((i) => !i.getAttribute('width') || !i.getAttribute('height')).length,
      eagerBelow: real.filter((i) => i.loading !== 'lazy' && i.getBoundingClientRect().top > fold).length,
      held: imgs.filter(held).length,
      dpr: devicePixelRatio,
      oversized,
    },
  }
})()`
