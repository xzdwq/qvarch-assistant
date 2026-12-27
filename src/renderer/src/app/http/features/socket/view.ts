import { newRequest } from '@shared/http'
import { newSocket } from '@shared/httpSocket'
import type { HttpFeatureView } from '../../httpFeatureViews'
import HttpSocketTab from './HttpSocketTab.vue'

export const view: HttpFeatureView = {
  requestTabs: { socket: { view: HttpSocketTab, bind: (req) => ({ req }) } },
  adds: (c) => [{ label: 'WebSocket', icon: 'zap', title: 'Запрос с адресом wss:// — соединение, в которое можно писать', run: () => c.addNode({ ...newRequest('Новый WebSocket'), url: 'wss://', socket: newSocket() }) }],
}
