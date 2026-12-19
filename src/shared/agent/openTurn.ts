/** An agent's turn going on (kept on disk: the app closed meanwhile — the next start tells its room it was cut). */
export interface OpenTurn {
  turn: string
  room: string
  /** The agent as the chat knows it (it says so in the room by this id). */
  agent?: string
  agentName: string
  at: number
  /** The step it was taking (the tool about to be called). */
  tool?: string
}

/** An open turn as read back (anything else — dropped). */
export function openTurnOf(v: unknown): OpenTurn | undefined {
  const x = v as Partial<OpenTurn> | null
  if (!x || typeof x.turn !== 'string' || typeof x.room !== 'string' || typeof x.agentName !== 'string' || typeof x.at !== 'number') return undefined
  return { turn: x.turn, room: x.room, ...(typeof x.agent === 'string' ? { agent: x.agent } : {}), agentName: x.agentName, at: x.at, ...(typeof x.tool === 'string' ? { tool: x.tool } : {}) }
}

/** What the room is told of a turn the app's restart cut. */
export const leftOverText = (t: OpenTurn): string => `Ход прерван перезапуском приложения${t.tool ? ` на шаге: ${t.tool}` : ''}. Повторите просьбу, если нужно.`
