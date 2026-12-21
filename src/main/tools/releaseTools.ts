import { readProjects } from '../release/config'
import type { McpTool } from '../mcp'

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
      description: 'Проекты раздела «Релиз»: репозиторий, основная и dev-ветки, удалённый репозиторий, шаблон релизных веток. Сборку релиза делает пользователь в разделе; git-команды в репозитории — term_run.',
      inputSchema: { type: 'object', properties: {} },
      run: async () =>
        readProjects()
          .map((p) => `- «${p.name}» (${p.id}) · ${p.repositoryPath} · main: ${p.mainBranch} · dev: ${p.devBranch} · remote: ${p.remoteName} · релизные ветки: ${p.releaseBranchPattern}`)
          .join('\n') || 'Проектов релиза нет',
    },
  ]
}
