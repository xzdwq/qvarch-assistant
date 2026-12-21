import type { Component } from 'vue'
import { lazyView } from '../lib/lazyView'
import type { View } from '../lib/views'

/**
 * The window's section screens, each loaded the first time it is shown (not with the window's start). One table for
 * every place that shows them: the main area, the split, «Инструменты».
 */
export const SECTION_VIEWS = {
  work: lazyView(() => import('./WorkView.vue')),
  notebook: lazyView(() => import('./NotebookView.vue')),
  release: lazyView(() => import('./ReleaseView.vue')),
  browser: lazyView(() => import('./BrowserView.vue')),
  http: lazyView(() => import('./HttpView.vue')),
  terminal: lazyView(() => import('./TerminalView.vue')),
  tools: lazyView(() => import('./ToolsView.vue')),
  settings: lazyView(() => import('./SettingsView.vue')),
} satisfies Record<View, Component>
