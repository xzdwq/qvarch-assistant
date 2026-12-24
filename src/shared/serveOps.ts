/** An operation another process asks this window for: its arguments in, a promise of the answer out. */
export type ServedOp = (args: Record<string, unknown>) => Promise<unknown>

/**
 * The handler of asks coming from another process: the op is looked up in `ops` and its answer (or why it failed —
 * an unknown op, a thrown error) goes back by `reply(id, ok, value | message)`. An ask told again while it is worked
 * on (the window said it is ready just as it was asked) is done once.
 */
export function serveOps(ops: Readonly<Record<string, ServedOp>>, reply: (id: string, ok: boolean, value: unknown) => void) {
  const going = new Set<string>()
  return (id: string, op: string, args: Record<string, unknown> | undefined): void => {
    if (going.has(id)) return
    const fn = Object.hasOwn(ops, op) ? ops[op] : undefined
    if (!fn) return reply(id, false, `Неизвестная операция ${op}`)
    going.add(id)
    const done = (ok: boolean, value: unknown) => {
      going.delete(id)
      reply(id, ok, value)
    }
    fn(args ?? {}).then(
      (v) => done(true, v),
      (e: unknown) => done(false, e instanceof Error ? e.message : String(e)),
    )
  }
}
