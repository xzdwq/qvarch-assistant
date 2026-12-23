/** The groups of the components' menu (the toolbar's «Компоненты», a template's «Добавить»); each «@» command says its own. */
export const COMPONENT_GROUPS = ['text', 'data', 'run', 'media'] as const
export type ComponentGroup = (typeof COMPONENT_GROUPS)[number]
export const COMPONENT_GROUP_TITLE: Record<ComponentGroup, string> = { text: 'Текст и оформление', data: 'Данные', run: 'Запросы и проверки', media: 'Медиа и общение' }
