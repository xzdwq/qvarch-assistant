/** The theme's contrasts, from the softest (own module: the settings' types and the theme both take it). */
export const CONTRASTS = ['soft', 'normal', 'high'] as const
export type Contrast = (typeof CONTRASTS)[number]

/** The theme's schemes as the user picks them: `system` — as Windows is now. */
export const SCHEMES = ['dark', 'light', 'system'] as const
export type Scheme = (typeof SCHEMES)[number]
/** The scheme a window shows (`system` already resolved). */
export type ShownScheme = Exclude<Scheme, 'system'>
