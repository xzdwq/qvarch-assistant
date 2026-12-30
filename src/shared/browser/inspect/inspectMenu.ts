import type { FeaturePart } from '../../agent/featureAi'
import { COPY_INFO } from './constants'
import { HIDE_INFO } from './pageCommands'

/** The items of the inspector's menu on an element (the page's context menu). */
export const INSPECT_MENU_ITEMS = ['copy', 'hide', 'restore', 'edit', 'pin', 'devtools'] as const
export type InspectMenuItem = (typeof INSPECT_MENU_ITEMS)[number]

/** Each item: its name in the menu, how the agent does the same (a submenu — its own items, each saying it). */
export const INSPECT_MENU: Record<InspectMenuItem, FeaturePart> = {
  copy: { label: 'Скопировать', ai: { tools: ['page_eval', 'page_read', 'page_look', 'page_shot'] }, parts: COPY_INFO },
  hide: { label: 'Скрыть элемент', ai: { tools: ['page_eval'] }, parts: HIDE_INFO },
  restore: { label: 'Вернуть скрытые', ai: { tools: ['page_eval'] } },
  edit: { label: 'Редактировать текст на странице', ai: { tools: ['page_eval'] } },
  pin: { label: 'Закрепить элемент', ai: { none: 'выбор элемента для меню — жест человека мышью' } },
  devtools: { label: 'Открыть в DevTools', ai: { none: 'DevTools — окно человека; агенту страница доступна через page_eval и page_inspect' } },
}
