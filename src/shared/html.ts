/** Text put into HTML / XML made by hand. */

const ENTITIES: Record<string, string> = { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }

/** Text safe anywhere in HTML: in an element and in an attribute value (either quotes). */
export const escapeHtml = (s: string): string => s.replace(/[&<>"']/g, (c) => ENTITIES[c])

/** Text of an element only (quotes kept as they are — XML / HTML a person reads as source). */
export const escapeText = (s: string): string => s.replace(/[&<>]/g, (c) => ENTITIES[c])
