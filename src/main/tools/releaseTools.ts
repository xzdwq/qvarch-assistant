import { readProjects } from '../release/config'
import type { McpTool } from '../mcp'
import type { ToolModule } from './toolModule'
import { toolDoc } from '../../shared/agent/spec/toolDoc'

/** The releases: their projects and state. */
export const toolModule: ToolModule = { area: 'release', about: 'релизы', tools: releaseTools }

/**
 * The release section for an agent: its projects (the repository, the branches it builds from) — to answer about them
 * and work in the repository with the terminal. A release itself is built in the section by the person (its git steps
 * and conflicts are theirs to decide).
 */
export function releaseTools(): McpTool[] {
  return [
    {
      name: 'release_projects',
      access: 'read',
      description: toolDoc({ does: 'Проекты раздела «Релиз» (сборку релиза делает пользователь в разделе)', not: 'git-команд в репозитории — term_run', returns: 'репозиторий, основная и dev-ветки, удалённый репозиторий, шаблон релизных веток' }),
      inputSchema: { type: 'object', properties: {} },
      run: async () =>
        readProjects()
          .map((p) => `- «${p.name}» (${p.id}) · ${p.repositoryPath} · main: ${p.mainBranch} · dev: ${p.devBranch} · remote: ${p.remoteName} · релизные ветки: ${p.releaseBranchPattern}`)
          .join('\n') || 'Проектов релиза нет',
    },
  ]
}
