import type { AgentProfile } from '../../shared/agent/profiles'
import type { ToolCtx } from '../mcpTools'

/** The app-wide search as an agent has it: one held to folders finds only what is in them. */
export const ownFind =
  (find: ToolCtx['find'], profile: Pick<AgentProfile, 'folders'>): ToolCtx['find'] =>
  (ask) =>
    find({ ...ask, folders: profile.folders })
