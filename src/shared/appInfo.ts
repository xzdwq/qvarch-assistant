/** «Свойства»: what the app is built of and runs on — asked of main, shown and copied by the window. */
export interface AppInfo {
  /** The app's own version. */
  app: string
  /** How it was started: the portable file, the installed app, from the sources. */
  build: AppBuild
  chromium: string
  electron: string
  node: string
  v8: string
  /** Windows: its name and its build. */
  system: string
  arch: string
  /** The computer's memory, bytes. */
  memory: number
  /** What the app's browser calls itself to the sites. */
  userAgent: string
  /** The app's file and the folder of its data. */
  exe: string
  data: string
}

export const APP_BUILD_LABELS = { portable: 'portable', installed: 'установленная', dev: 'из исходников' } as const
export type AppBuild = keyof typeof APP_BUILD_LABELS

export interface AppInfoRow {
  label: string
  value: string
}
/** The lines of «Свойства», in their order. */
export function appInfoRows(i: AppInfo): AppInfoRow[] {
  return [
    { label: 'Qvarch Assistant', value: `${i.app} (${APP_BUILD_LABELS[i.build]})` },
    { label: 'Chromium', value: i.chromium },
    { label: 'Electron', value: i.electron },
    { label: 'Node.js', value: i.node },
    { label: 'V8', value: i.v8 },
    { label: 'Система', value: `${i.system}, ${i.arch}` },
    { label: 'Память', value: `${Math.round(i.memory / 1024 ** 3)} ГБ` },
    { label: 'User-Agent браузера', value: i.userAgent },
    { label: 'Файл программы', value: i.exe },
    { label: 'Папка с данными', value: i.data },
  ]
}
/** The lines as a text (for a message about a fault). */
export const appInfoText = (rows: readonly AppInfoRow[]): string => rows.map((r) => `${r.label}: ${r.value}`).join('\n')
