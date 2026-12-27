import type { ToolRisk } from '@shared/agent/toolPolicy'
import type { AgentArgs } from './httpFeature'

/** What a feature's agent tools do, in the window (`features/<id>/ops.ts`, its `ops`) — by the names in its spec. */
export interface HttpFeatureOps {
  tools: Record<string, (a: AgentArgs) => Promise<string>>
  /** How risky a call is — of the tools whose risk is `asks`. */
  risks?: Record<string, (a: AgentArgs) => Promise<ToolRisk>>
}
