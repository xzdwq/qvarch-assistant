import type { AppContext } from '../app/appContext'
import { PopLayer } from '../app/popLayer'
import { handle, listen } from './router'

/** The layer of the popovers over the browser's pages: frames from the main window, acts from the layer's page. */
export function registerPopLayerIpc(app: AppContext): void {
  const layer = new PopLayer(app.mainDir, () => app.windows.main)
  const fromMain = (wc: Electron.WebContents) => !!app.windows.main && !app.windows.main.isDestroyed() && app.windows.main.webContents === wc
  listen('popLayerPrepare', (e, css) => fromMain(e.sender) && layer.prepare(css))
  listen('popLayerShow', (e, frame) => fromMain(e.sender) && layer.show(frame))
  listen('popLayerHide', (e) => fromMain(e.sender) && layer.hide())
  handle('popLayerYields', (e) => fromMain(e.sender) && layer.yieldKeyboard())
  listen('popLayerInput', (e, input) => layer.isLayer(e.sender) && layer.input(input))
}
