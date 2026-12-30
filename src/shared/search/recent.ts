/** What was opened from the search line, the last first: ids only — their names are asked for anew (renamed, gone). */
const RECENT_MAX = 8

export const withoutRecent = (list: readonly string[], id: string): string[] => list.filter((x) => x !== id)
export const withRecent = (list: readonly string[], id: string): string[] => [id, ...withoutRecent(list, id)].slice(0, RECENT_MAX)
