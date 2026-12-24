/// <reference types="vite/client" />
import type { BrowserExtension } from '../../shared/extensions/model'
import type { AppHost, AppMethod } from './appHost'

/** What each area does, found by the build: every `app/<id>.ts` (its `actions`; described in shared/extensions/app). */
const FOUND = import.meta.glob<Record<string, AppMethod>>('./app/*.ts', { eager: true, import: 'actions' })
export type ActionTable = Readonly<Record<string, Readonly<Record<string, AppMethod>>>>
export const appActionTable = (): ActionTable => Object.fromEntries(Object.entries(FOUND).map(([path, actions]) => [path.replace(/^.*\/|\.ts$/g, ''), actions]))

/** Calls of one extension waiting at once at most. */
const WAITING_MAX = 20

/** The background that called is stopped or replaced: nobody waits for the answer. */
export class BackgroundGone extends Error {
  constructor() {
    super('фон остановлен')
  }
}

/** `ext.app` of the extensions' backgrounds: a call done only within the areas opened to its extension. */
export class AppActions {
  private readonly waiting = new Map<string, Set<AbortController>>()

  constructor(
    private readonly host: AppHost,
    private readonly table: ActionTable = appActionTable(),
  ) {}

  async call(x: BrowserExtension, area: string, method: string, args: readonly unknown[]): Promise<unknown> {
    if (!x.on) throw new Error('Расширение выключено')
    const fn = Object.hasOwn(this.table, area) && Object.hasOwn(this.table[area], method) ? this.table[area][method] : undefined
    if (!fn) throw new Error(`Нет действия ext.app.${area}.${method}`)
    if (!x.access.includes(area)) throw new Error(`нет доступа к ${area}: добавь в access`)
    const mine = this.waiting.get(x.id) ?? new Set()
    if (mine.size >= WAITING_MAX) throw new Error(`Слишком много вызовов сразу (до ${WAITING_MAX})`)
    this.waiting.set(x.id, mine)
    const ac = new AbortController()
    mine.add(ac)
    try {
      return await Promise.race([
        (async () => fn(this.host, { extId: x.id, name: x.name, signal: ac.signal }, ...args))(),
        new Promise<never>((_, fail) => ac.signal.addEventListener('abort', () => fail(new BackgroundGone()), { once: true })),
      ])
    } finally {
      mine.delete(ac)
    }
  }
  /** An extension's background stopped or started anew: what it waited for is dropped. */
  stopped(extId: string): void {
    const mine = this.waiting.get(extId)
    this.waiting.delete(extId)
    for (const ac of mine ?? []) ac.abort()
  }
}
