import type { QaAppApi } from './api/appApi'
import type { QaTrackerApi } from './api/trackerApi'
import type { QaToolsApi } from './api/toolsApi'
import type { QaIntegrationsApi } from './api/integrationsApi'
import type { QaTransportApi } from './api/transportApi'
import type { QaNotebookApi } from './api/notebookApi'
import type { QaBrowserApi } from './api/browserApi'
import type { QaRunnersApi } from './api/runnersApi'
import type { QaAgentApi } from './api/agentApi'
import type { QaSafeApi } from './api/safeApi'
import type { QaSearchApi } from './api/searchApi'

export type { IslandLayout, AppCommand } from './api/appApi'
export type { McpClient, McpInfoView } from './api/integrationsApi'
export type { PwStep, PwTarget, NoteRunFrame, PwResult } from './runner/pwJob'
export type { QaAppApi, QaTrackerApi, QaToolsApi, QaIntegrationsApi, QaTransportApi, QaNotebookApi, QaBrowserApi, QaRunnersApi, QaAgentApi, QaSafeApi, QaSearchApi }

/**
 * Everything a renderer can ask the main process for. Exposed as `window.qa`. Each area's methods live in its own
 * interface (`shared/api/<area>Api.ts`); a new method — its area's interface + a line in QA_ROUTES.
 */
export interface QaApi extends QaAppApi, QaTrackerApi, QaToolsApi, QaIntegrationsApi, QaTransportApi, QaNotebookApi, QaBrowserApi, QaRunnersApi, QaAgentApi, QaSafeApi, QaSearchApi {}
