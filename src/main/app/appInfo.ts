import { app } from 'electron'
import { arch, release, totalmem, version } from 'node:os'
import type { AppBuild, AppInfo } from '../../shared/appInfo'

/** How this copy was started (the portable app runs from its unpacked copy: its own file is told by the launcher). */
const buildNow = (): AppBuild => (!app.isPackaged ? 'dev' : process.env.PORTABLE_EXECUTABLE_FILE ? 'portable' : 'installed')

/** What the app is built of and runs on («Свойства»). */
export function readAppInfo(dataDir: string): AppInfo {
  const v = process.versions
  return {
    app: app.getVersion(),
    build: buildNow(),
    chromium: v.chrome,
    electron: v.electron,
    node: v.node,
    v8: v.v8,
    system: `${version()} (${release()})`,
    arch: arch(),
    memory: totalmem(),
    userAgent: app.userAgentFallback,
    exe: process.env.PORTABLE_EXECUTABLE_FILE ?? app.getPath('exe'),
    data: dataDir,
  }
}
