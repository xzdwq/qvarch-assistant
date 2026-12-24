/** What the map's parts share and nothing outside needs. */

export const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i

/** A key that names a secret (its value is hidden). */
export const SECRET = /pass(word)?|pwd|token|secret|authori[sz]ation|api[-_]?key|otp|^pin$|pincode|cvv|cookie|session/i

/** A text of an address decoded; one with a stray % (typed halfway, not encoded at all) — as it is. */
export const decoded = (s: string): string => {
  try {
    return decodeURIComponent(s)
  } catch {
    return s
  }
}

/** A body read as JSON when it looks like an object / array (else undefined). */
export const parseJson = (s?: string): unknown => {
  if (!s || !/^\s*[[{]/.test(s)) return undefined
  try {
    return JSON.parse(s)
  } catch {
    return undefined
  }
}
