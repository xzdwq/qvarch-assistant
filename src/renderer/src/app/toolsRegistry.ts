import type { Component } from 'vue'
import type { MovableSection, ToolId } from '@shared/places'
import { lazyView } from '../lib/lazyView'
import { sectionLook } from '../lib/views'
import { SECTION_VIEWS } from './sectionViews'

/** An item of «Инструменты»: what it is called, its screen; `alive` — once opened it stays (hidden when another is shown). */
export interface ToolItem {
  icon: string
  label: string
  hint: string
  view: Component
  alive?: boolean
}
/** «Инструменты»'s own tools (each loaded the first time it is shown). */
const TOOL_ITEMS: Record<ToolId, ToolItem> = {
  diff: { icon: 'diff', label: 'Сравнение текстов', hint: 'Два текста или JSON: что изменилось', view: lazyView(() => import('../components/tools/DiffTool.vue')) },
  codec: { icon: 'binary', label: 'Кодировки', hint: 'JWT, UUID, Base64 (и изображения), хэши MD5 / SHA', view: lazyView(() => import('../components/tools/CodecTool.vue')) },
  yaml: { icon: 'braces', label: 'JSON ↔ YAML', hint: 'Перевод в обе стороны и форматирование', view: lazyView(() => import('../components/tools/YamlTool.vue')) },
  regex: { icon: 'regex', label: 'Регулярные выражения', hint: 'Проверка, группы, замена, код', view: lazyView(() => import('../components/tools/RegexTool.vue')) },
  time: { icon: 'timer', label: 'Timestamp', hint: 'Unix-время, ISO, RFC, часовые пояса', view: lazyView(() => import('../components/tools/TimestampTool.vue')) },
  cron: { icon: 'repeat', label: 'Cron', hint: 'Выражение ↔ расписание словами, ближайшие запуски', view: lazyView(() => import('../components/tools/CronTool.vue')) },
  clip: { icon: 'clipboard', label: 'Буфер обмена', hint: 'Всё, что вы копировали', view: lazyView(() => import('../components/tools/ClipTool.vue')) },
  pdf: { icon: 'signature', label: 'Подпись PDF', hint: 'Подписать PDF-документ', view: lazyView(() => import('./PdfSignView.vue')) },
}
/** The sections as items of «Инструменты» (when moved there). The browser and the notes stay once opened. */
const SECTION_ITEMS: Record<MovableSection, ToolItem> = {
  notebook: { ...sectionLook('notebook'), hint: 'Заметки, исполняемые блоки, доски', view: SECTION_VIEWS.notebook, alive: true },
  release: { ...sectionLook('release'), hint: 'Сборка релиза из веток', view: SECTION_VIEWS.release },
  browser: { ...sectionLook('browser'), hint: 'Встроенный браузер: проверки, запись, карта API', view: SECTION_VIEWS.browser, alive: true },
  http: { ...sectionLook('http'), hint: 'Коллекция запросов', view: SECTION_VIEWS.http },
}
export const toolItem = (id: string): ToolItem | undefined => (id in TOOL_ITEMS ? TOOL_ITEMS[id as ToolId] : id in SECTION_ITEMS ? SECTION_ITEMS[id as MovableSection] : undefined)
