import type { Component } from 'vue'
import type { PublicSettings } from '@shared/types'

/** What «Моя работа» gives a tab's screen: the settings, the day asked for, the ways to open a day and the settings. */
export interface WorkTabCtx {
  settings: PublicSettings
  /** A day (a block on it) asked for — Работа shows it. */
  focus?: { day: string; entryId?: string; n: number }
  /** A day (a block on it) opened — in Работа. */
  open: (day: string, entryId?: string) => void
  openSettings: () => void
}
/** A tab's screen (`tabs/<id>/view.ts`, its `view`): the component and its props and listeners. */
export interface WorkTabView {
  view: Component
  bind: (ctx: WorkTabCtx) => Record<string, unknown>
}

/** The tabs' screens, found by the build (every tab has one — the tests check it). */
const FOUND = import.meta.glob<WorkTabView>('./tabs/*/view.ts', { eager: true, import: 'view' })
const BY_ID = new Map(Object.entries(FOUND).map(([file, v]) => [file.split('/')[2], v]))

/** A tab's screen. */
export function workTabViewOf(id: string): WorkTabView {
  const v = BY_ID.get(id)
  if (!v) throw new Error(`Вкладка «${id}» без экрана (work/tabs/${id}/view.ts)`)
  return v
}
