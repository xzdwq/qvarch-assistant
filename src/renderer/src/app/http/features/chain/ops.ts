import { allRequests, type HttpDoc } from '@shared/http'
import { chainPlan, failedPlan } from '@shared/httpChainPlan'
import { mayChange, ONLY_BY_HAND } from '@shared/httpGuard'
import { withHttpDoc } from '../../../../lib/httpImport'
import { chainRun, startChain } from '../../../../lib/httpRuns'
import { pickHttp } from '../../../../lib/views'
import { httpFolderOf, textOf } from '../../agentArgs'
import type { AgentArgs } from '../../httpFeature'
import type { HttpFeatureOps } from '../../httpFeatureOps'
import { chainText } from './agent'

const folderOf = (a: AgentArgs) =>
  withHttpDoc((d) => {
    const doc = JSON.parse(JSON.stringify(d)) as HttpDoc
    return { doc, folder: httpFolderOf(doc, textOf(a.folder, 'folder — id или путь папки')) }
  }, false)

export const ops: HttpFeatureOps = {
  risks: {
    async http_folder_run(a) {
      const { doc, folder } = await folderOf(a)
      return mayChange(doc, allRequests(folder.children).map((x) => x.req)) ? 'risky' : 'write'
    },
  },
  tools: {
    async http_folder_run(a) {
      const { doc, folder } = await folderOf(a)
      const last = chainRun.value
      if (last?.running) throw new Error('Уже выполняется другая папка — дождись её конца')
      const ids = allRequests(folder.children).map((x) => x.req.id)
      if (!ids.length) throw new Error('В папке нет запросов')
      const plan = a.failed === true ? last?.folderId === folder.id && failedPlan(last.plan, last.steps) : chainPlan(folder, ids)
      if (!plan) return 'В последнем прогоне этой папки ничего не упало (или она ещё не запускалась)'
      pickHttp(folder.id)
      const run = await startChain(folder.id, plan, doc)
      if (!run) throw new Error('Уже выполняется другая папка — дождись её конца')
      return run.needsYes ? `${run.needsYes}\n${ONLY_BY_HAND}` : chainText(doc, run)
    },
  },
}
