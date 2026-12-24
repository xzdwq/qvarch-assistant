/** What a picture adds to its right-click menu (components/ImageMenu): what can be done to it where it stands. */
export interface ImageMenuItem {
  label: string
  icon: string
  /** Under a line, in red. */
  danger?: boolean
  run: () => void
}
type Items = () => ImageMenuItem[]
const OF = new WeakMap<Element, Items>()

/** `v-image-menu="() => items"` on an <img>: its own lines, asked for when the menu opens. */
export const vImageMenu = {
  mounted: (el: HTMLImageElement, b: { value: Items }) => void OF.set(el, b.value),
  updated: (el: HTMLImageElement, b: { value: Items }) => void OF.set(el, b.value),
}
export const imageMenuItems = (img: Element): ImageMenuItem[] => OF.get(img)?.() ?? []
