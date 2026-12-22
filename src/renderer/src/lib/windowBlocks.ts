/**
 * The marker of the window's rounded blocks (the sections' block, the chat panel, the terminal's panel): what is drawn
 * over the window inside one — a browser's native page — is rounded by it where it reaches the block's corners.
 */
export const WINDOW_BLOCK = 'data-window-block'
/** The marker as a block's attributes (`v-bind="windowBlock"`). */
export const windowBlock = { [WINDOW_BLOCK]: '' } as const
