/** Checks of values read from outside (a file, storage, a message): what they are, or a default. */

/** A plain record: an object, not null, not an array. */
export const isRecord = (x: unknown): x is Record<string, unknown> => typeof x === 'object' && x !== null && !Array.isArray(x)

/** A finite number kept within [lo, hi]; anything else — `def`. */
export const clampNum = (v: unknown, lo: number, hi: number, def: number): number => (typeof v === 'number' && Number.isFinite(v) ? Math.min(hi, Math.max(lo, v)) : def)
