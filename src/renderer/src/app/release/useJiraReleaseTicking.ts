import type { JiraVersion } from '@shared/jira'
import { ipcErrorText } from '@shared/releaseView'
import { dropTaskBranchesRequest, requestTaskBranches, rs } from '../../lib/releaseStore'

/**
 * A Jira release picked over the branch list: its task keys go to the session, which finds their branches
 * among ALL branches (the list limit does not matter) and the section ticks them and builds the chronology.
 */
export function useJiraReleaseTicking() {
  async function onRelease(v: JiraVersion | undefined): Promise<void> {
    rs.jiraRelease = v
    rs.jiraReleaseInfo = ''
    dropTaskBranchesRequest()
    // cleared: only the release goes, the ticked branches stay
    if (!v) return
    rs.jiraBusy = true
    try {
      const keys = await window.qa.jiraVersionIssues(v.id)
      if (rs.jiraRelease?.id !== v.id) return
      if (!keys.length) {
        rs.jiraBusy = false
        rs.jiraReleaseInfo = 'в релизе нет задач'
        return
      }
      requestTaskBranches(keys)
    } catch (e) {
      if (rs.jiraRelease?.id !== v.id) return
      rs.jiraBusy = false
      rs.jiraReleaseInfo = `Jira: ${ipcErrorText(e)}`
    }
  }
  return { onRelease }
}
