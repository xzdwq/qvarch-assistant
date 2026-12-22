import type { UiPrefs } from './types'

/**
 * Where the main window's sections stand: on the header's bar, or inside «Инструменты» (next to its own tools). The
 * person decides (Настройки → Оформление → Меню): which section goes where, the order on the bar and in the tools.
 * What may stand where comes from the modules (each section says its place, «Инструменты»' tools are its modules):
 * `MenuPlaces`, given by the window.
 */

/** What may stand where: the sections that may move into «Инструменты», the ones there until the person says otherwise, its own tools. */
export interface MenuPlaces {
  movable: readonly string[]
  byDefault: readonly string[]
  tools: readonly string[]
}

type Menu = UiPrefs['menu']

/** A section stands in «Инструменты»: put there, or there by default and never put on the bar. */
const inTools = (menu: Menu, id: string, p: MenuPlaces): boolean =>
  p.movable.includes(id) && (menu.tools.includes(id) || (p.byDefault.includes(id) && !menu.order.includes(id)))

/** A place of the menu: on the bar, or in «Инструменты». */
export const placeOf = (menu: Menu, id: string, p: MenuPlaces): 'header' | 'tools' => (p.tools.includes(id) || inTools(menu, id, p) ? 'tools' : 'header')

/** The bar's sections in the person's order (the ones in «Инструменты» left out; new / unknown — at their default place). */
export function headerIds<T extends string>(menu: Menu, all: readonly T[], p: MenuPlaces): T[] {
  const rank = (id: string) => {
    const i = menu.order.indexOf(id)
    return i < 0 ? menu.order.length + all.indexOf(id as T) : i
  }
  return all.filter((id) => placeOf(menu, id, p) === 'header').sort((a, b) => rank(a) - rank(b))
}
/** «Инструменты» in the person's order: the sections there and the own tools (one not placed yet — at the end). */
export function toolsIds(menu: Menu, p: MenuPlaces): string[] {
  const listed = menu.tools.filter((id) => p.tools.includes(id) || inTools(menu, id, p))
  const unplaced = [...p.byDefault.filter((id) => inTools(menu, id, p)), ...p.tools].filter((id) => !listed.includes(id))
  return [...listed, ...unplaced]
}
/**
 * A section moved to the bar / into «Инструменты» (it goes to the end there; shown — never hidden on the move);
 * `bar` — the bar's sections as they stand now (their order is kept as it is shown).
 */
export function moveSection(menu: Menu, id: string, to: 'header' | 'tools', bar: readonly string[], p: MenuPlaces): Menu {
  const tools = toolsIds(menu, p).filter((x) => x !== id)
  return {
    order: [...bar.filter((x) => x !== id), ...(to === 'header' ? [id] : [])],
    hidden: menu.hidden.filter((x) => x !== id),
    tools: to === 'tools' ? [...tools, id] : tools,
  }
}
/** «Инструменты»'s order as the person dragged it (only what may stand there). */
export const reorderTools = (menu: Menu, ids: readonly string[], p: MenuPlaces): Menu => ({ ...menu, tools: ids.filter((id) => p.tools.includes(id) || p.movable.includes(id)) })
