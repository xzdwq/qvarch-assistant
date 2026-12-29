/**
 * What runs in the page around a picture of the whole of it, as text (in a world of its own: the site's scripts are not
 * touched): what scrolls there — the page or a block inside it; scrolled through once (images loaded on approach),
 * taken to the top; put back after.
 */

/** Screens scrolled through at most (an endless page grows as it is scrolled), and the wait on each, ms. */
const SCREENS = 40
const SCREEN_MS = 70
/** The wait for the images still loading, ms. */
const IMAGES_MS = 2000

const START = `(async () => {
  const wait = (ms) => new Promise((r) => setTimeout(r, ms))
  const root = document.scrollingElement || document.documentElement
  const hidden = (el) => el.scrollHeight - el.clientHeight
  // what scrolls: the page itself, else the largest scrolled block (at least a third of the screen)
  const rootScrolls = hidden(root) > 1 && !/hidden|clip/.test(getComputedStyle(document.documentElement).overflowY)
  let el = root
  if (!rootScrolls) {
    let best = innerWidth * innerHeight / 3
    for (const x of document.querySelectorAll('*')) {
      const area = x.clientWidth * x.clientHeight
      if (x === root || x === document.body || area < best || hidden(x) <= 1) continue
      if (!/auto|scroll|overlay/.test(getComputedStyle(x).overflowY)) continue
      best = area
      el = x
    }
  }
  const go = (top, left) => el.scrollTo({ top, left, behavior: 'instant' })
  globalThis.__qaShot = { el, top: el.scrollTop, left: el.scrollLeft, go }
  const step = Math.max(200, el === root ? innerHeight : el.clientHeight)
  const end = Math.min(el.scrollHeight, step * ${SCREENS})
  for (let y = 0; y < end; y += step) { go(y, 0); await wait(${SCREEN_MS}) }
  const until = Date.now() + ${IMAGES_MS}
  while (Date.now() < until && [...document.images].some((i) => !i.complete && i.getClientRects().length)) await wait(100)
  go(0, 0)
  await wait(100)
  return { inner: el !== root, hidden: hidden(el) }
})()`
const HIDDEN = `(async () => {
  await new Promise((r) => setTimeout(r, 200))
  const s = globalThis.__qaShot
  s?.go(0, 0)
  return s ? s.el.scrollHeight - s.el.clientHeight : 0
})()`
const BACK = `(() => {
  const s = globalThis.__qaShot
  delete globalThis.__qaShot
  s?.go(s.top, s.left)
  return true
})()`
/** The page drawn anew (what was taken off it is gone from the screen). */
const DRAWN = `new Promise((r) => requestAnimationFrame(() => requestAnimationFrame(() => r(true))))`

/** What `start` found: the scroll is a block's inside the page, how much of it is out of sight (px of the page). */
export interface ShotScroll {
  inner: boolean
  hidden: number
}
export const SHOT_PAGE = { start: START, hidden: HIDDEN, back: BACK, drawn: DRAWN } as const
