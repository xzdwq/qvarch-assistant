/** Short random ids: letters and digits, `len` of them at most (unique enough within one list, not across the world). */
export const shortId = (len = 8): string => Math.random().toString(36).slice(2, 2 + len)

/** A short id with the moment's tail: ids made in a row stay apart even when random repeats. */
export const stampedId = (): string => shortId() + Date.now().toString(36).slice(-4)
