/** A text cut at n characters, «…» after the cut (a short one — as it is). */
export const cutText = (t: string, n: number): string => (t.length > n ? `${t.slice(0, n)}…` : t)
