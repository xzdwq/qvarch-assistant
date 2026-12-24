import * as Y from 'yjs'
import type { DeviceInfo } from '../../../../src/shared/transport/protocol'
import { isPeerSel, type PeerSel } from '../../../../src/shared/transport/places'
import { ROLE_RIGHTS } from '../../../../src/shared/transport/space'
import { RpcFail, text, uuid, yjsUpdate, type ModuleFactory, type Session } from '../../module'
import { COMPACT_EVERY, DOC_MIGRATIONS, DocStore } from './docStore'

/** A document held in memory while someone has it open. */
interface Live {
  y: Y.Doc
  space: string
  /** The devices that have it open (they get its updates). */
  open: Set<string>
  /** Updates kept since the last merge into the state. */
  since: number
  /** Where each one who has it open is in it (told by them; never kept). */
  cursors: Map<string, { device: DeviceInfo; sel: PeerSel }>
}
/** A document's place in memory: from its load on, while it is open or a call works with it. */
interface Held {
  loaded: Promise<Live>
  live?: Live
  /** Calls working with it now: it stays in memory till they end (else the next one would load it without their edit). */
  using: number
}
const b64 = (u: Uint8Array) => Buffer.from(u).toString('base64')

/**
 * Shared documents, live: a document opened is held in memory (loaded once — two opening it at once share the load),
 * an edit applied, kept and sent to the others who have it open; every so many edits — merged into the state. Who has
 * it open — sent to them (presence). The last one closing it — it leaves memory.
 */
export const docModule: ModuleFactory = (ctx) => {
  const store = new DocStore(ctx.db)
  ctx.ports.provide('docs', { init: (sql, doc, update, author) => store.append(doc, update, author, sql).then(() => undefined) })
  const held = new Map<string, Held>()

  /** `fn` with the document in memory (loaded when it is not there). */
  async function use<T>(doc: string, space: string, fn: (l: Live) => Promise<T>): Promise<T> {
    let h = held.get(doc)
    if (!h) {
      h = { loaded: store.load(doc).then(({ y, pending }) => ({ y, space, open: new Set<string>(), since: pending, cursors: new Map() })), using: 0 }
      held.set(doc, h)
    }
    h.using++
    try {
      h.live = await h.loaded
      return await fn(h.live)
    } finally {
      h.using--
      release(doc, h)
    }
  }
  /** Nobody has it open and no call works with it — it leaves memory (it is kept). */
  function release(doc: string, h: Held): void {
    if (!h.using && !h.live?.open.size && held.get(doc) === h) held.delete(doc)
  }
  async function access(doc: string, s: Session) {
    const r = await ctx.ports.get('spaces').docRole(doc, s.device.id)
    if (!r) throw new RpcFail('denied', 'Нет доступа к этому документу')
    return r
  }
  /** Everyone with the document open told who is there. */
  async function presence(doc: string, l: Live): Promise<void> {
    const ids = [...l.open]
    const rows = await ctx.db.rows<DeviceInfo>('select id, name from qa_devices where id = any($1::text[]) order by name', [ids])
    ctx.delivery.send(ids, { e: 'doc.presence', p: { doc, devices: rows } })
  }
  /** A device no longer has the document open (the last one gone — it leaves memory). */
  async function close(doc: string, device: string): Promise<void> {
    const h = held.get(doc)
    const l = await h?.loaded
    if (!h || !l || !l.open.delete(device)) return
    release(doc, h)
    if (!l.open.size) return void l.cursors.clear()
    const had = l.cursors.get(device)
    l.cursors.delete(device)
    if (had) ctx.delivery.send([...l.open], { e: 'doc.cursor', p: { doc, device: had.device, sel: null } })
    await presence(doc, l)
  }
  const closeAll = (pick: (l: Live) => boolean, device: string) => {
    for (const [doc, h] of held)
      void h.loaded
        .then((l) => {
          if (pick(l)) return close(doc, device)
        })
        .catch(() => undefined)
  }
  ctx.bus.on('space.left', ({ space, device }) => closeAll((l) => l.space === space, device))

  return {
    name: 'doc',
    migrations: DOC_MIGRATIONS,
    onClose: (s) => closeAll(() => true, s.device.id),
    methods: {
      'doc.open': async (p, s) => {
        const doc = uuid(p, 'doc')
        const { space, role } = await access(doc, s)
        const sv = text(p, 'sv')
        return use(doc, space, async (l) => {
          let update: Uint8Array
          try {
            update = Y.encodeStateAsUpdate(l.y, sv ? Buffer.from(sv, 'base64') : undefined)
          } catch {
            throw new RpcFail('bad', 'sv: это не вектор состояния')
          }
          l.open.add(s.device.id)
          await presence(doc, l)
          // the cursors there are: seen at once
          for (const [id, c] of l.cursors) if (id !== s.device.id) ctx.delivery.send([s.device.id], { e: 'doc.cursor', p: { doc, device: c.device, sel: c.sel } })
          return { update: b64(update), sv: b64(Y.encodeStateVector(l.y)), role, space }
        })
      },
      'doc.update': async (p, s) => {
        const doc = uuid(p, 'doc')
        const { space, role } = await access(doc, s)
        if (!ROLE_RIGHTS[role].edit) throw new RpcFail('denied', 'Только чтение: править документ нельзя')
        const update = yjsUpdate(p, 'update')
        // (one who has it not open changes it too — a folder's note synced)
        return use(doc, space, async (l) => {
          Y.applyUpdate(l.y, update)
          await store.append(doc, update, s.device.id)
          ctx.delivery.send([...l.open].filter((d) => d !== s.device.id), { e: 'doc.update', p: { doc, update: b64(update), by: s.device.id } })
          if (++l.since >= COMPACT_EVERY) {
            l.since = 0
            await store.compact(doc)
          }
          return null
        })
      },
      'doc.cursor': async (p, s) => {
        const doc = uuid(p, 'doc')
        const l = await held.get(doc)?.loaded
        // (not open by this device — nothing to show: it opens it first)
        if (!l?.open.has(s.device.id)) return null
        if (p.sel !== null && !isPeerSel(p.sel)) throw new RpcFail('bad', 'sel: место курсора')
        if (p.sel) l.cursors.set(s.device.id, { device: s.device, sel: p.sel })
        else l.cursors.delete(s.device.id)
        ctx.delivery.send([...l.open].filter((d) => d !== s.device.id), { e: 'doc.cursor', p: { doc, device: s.device, sel: p.sel } })
        return null
      },
      'doc.close': async (p, s) => {
        await close(uuid(p, 'doc'), s.device.id)
        return null
      },
    },
  }
}
