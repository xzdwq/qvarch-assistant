import { nextTick } from 'vue'
import { cssZoomOf } from './cssZoom'

/** How long the elements travel to their new places. */
const TRAVEL_MS = 170
/** The travel each element is on now (a new one starts from where it has got to). */
const travels = new WeakMap<Element, Animation>()
const KEY = 'data-flip'

/**
 * The elements marked `data-flip="<key>"` put in new places smoothly: `change` redraws them (Vue's data), and each one
 * seen travels from where it was. A key is what an element shows, not which DOM node: a node redrawn as another column
 * goes from that column's old place. `still` — a key that is not moved (what is under the pointer).
 */
export async function flip(root: HTMLElement | undefined, change: () => void, still: (key: string) => boolean = () => false): Promise<void> {
  const calm = window.matchMedia('(prefers-reduced-motion: reduce)').matches
  if (!root || calm) return change()
  const all = () => [...root.querySelectorAll<HTMLElement>(`[${KEY}]`)]
  const inSight = (r: DOMRect) => r.bottom > 0 && r.top < innerHeight && r.right > 0 && r.left < innerWidth
  const was = new Map(all().map((el) => [el.getAttribute(KEY)!, el.getBoundingClientRect()]))
  change()
  await nextTick()
  const els = all()
  for (const el of els) travels.get(el)?.cancel()
  const zoom = cssZoomOf(root)
  // (every place read before any travel starts: one layout)
  const ways = els.flatMap((el) => {
    const key = el.getAttribute(KEY)!
    const from = was.get(key)
    const to = el.getBoundingClientRect()
    if (!from || still(key) || !(inSight(from) || inSight(to))) return []
    const x = (from.left - to.left) / zoom
    const y = (from.top - to.top) / zoom
    return Math.abs(x) + Math.abs(y) < 1 ? [] : [{ el, x, y }]
  })
  for (const { el, x, y } of ways) travels.set(el, el.animate([{ transform: `translate(${x}px, ${y}px)` }, { transform: 'none' }], { duration: TRAVEL_MS, easing: 'ease-out' }))
}
