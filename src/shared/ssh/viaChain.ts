import type { SshSession } from './sessions'

/** Sessions connected through other ones (`via` — the session whose server the connection goes from). */

type Linked = Pick<SshSession, 'id' | 'name' | 'via'>

/** The sessions a connection goes through, the nearest first; one that is gone, or a circle — why it cannot be made. */
export function viaChain(get: (id: string) => Linked | undefined, id: string): { ok: true; through: string[] } | { ok: false; error: string } {
  const start = get(id)
  if (!start) return { ok: false, error: 'Сессия не найдена' }
  const way = [start]
  for (let at = start; at.via; ) {
    const next = get(at.via)
    if (!next) return { ok: false, error: `Сессии, через которую подключается «${at.name}», больше нет — выберите другую в настройках сессии` }
    const met = way.some((x) => x.id === next.id)
    way.push(next)
    if (met) return { ok: false, error: `Подключение идёт по кругу: ${way.map((x) => x.name).join(' → ')}` }
    at = next
  }
  return { ok: true, through: way.slice(1).map((x) => x.id) }
}

/** The sessions that connect straight through this one. */
export const connectedVia = <T extends Linked>(list: readonly T[], id: string): T[] => (id ? list.filter((s) => s.via === id) : [])

/** The sessions this one may go through: not itself, none that goes through it already. */
export function viaChoices<T extends Linked>(list: readonly T[], id: string): T[] {
  const get = (x: string) => list.find((s) => s.id === x)
  return list.filter((s) => {
    const chain = viaChain(get, s.id)
    return s.id !== id && chain.ok && !chain.through.includes(id)
  })
}
