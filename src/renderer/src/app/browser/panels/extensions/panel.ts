import type { BrowserPanel } from '../browserPanel'

/** The extensions: own CSS / JS on sites, a background with buttons and traffic, search in the answers. */
export const panel: BrowserPanel = {
  order: 40,
  icon: 'puzzle',
  label: 'Расширения',
  words: ['расширения', 'extensions', 'скрипты сайта', 'userscript', 'css', 'plugins'],
  title: 'Расширения: свой CSS / JS на сайтах, фон с кнопками и трафиком, поиск в ответах',
  ai: { tools: ['ext_list', 'ext_get', 'ext_put', 'ext_remove', 'ext_reapply', 'ext_log'] },
}
